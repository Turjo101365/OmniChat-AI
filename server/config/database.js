const mysql = require('mysql2/promise');
const config = require('./env');
const { applySchema } = require('./schema');
const { executeMemoryQuery } = require('./memoryDatabase');

let pool = null;

function getPool() {
  if (!pool) {
    const poolConfig = {
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.name,
      waitForConnections: true,
      connectionLimit: config.db.connectionLimit,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
    };
    if (config.db.ssl) {
      poolConfig.ssl = config.db.ssl;
    }
    if (config.db.required) {
      // Hosted databases cut idle connections, so close them first
      poolConfig.maxIdle = Math.floor(config.db.connectionLimit / 2);
      poolConfig.idleTimeout = 60000;
    }
    pool = mysql.createPool(poolConfig);
  }
  return pool;
}

let useMemoryFallback = false;
let ready = false;
let retryTimer = null;
const RETRY_MS = 5000;

const CONNECTION_ERRORS = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'EAI_AGAIN',
  'PROTOCOL_CONNECTION_LOST',
  'ER_ACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'ER_CON_COUNT_ERROR',
]);

function isConnectionError(err) {
  return CONNECTION_ERRORS.has(err.code) || Boolean(err.fatal);
}

function unavailable() {
  const err = new Error('The database cannot be reached right now. Try again in a minute.');
  err.status = 503;
  return err;
}

async function query(sql, params = []) {
  if (config.db.required) {
    if (!ready) throw unavailable();
    try {
      const [rows] = await getPool().execute(sql, params);
      return rows;
    } catch (err) {
      if (!isConnectionError(err)) throw err;
      console.error(`[Database] MySQL unreachable (${err.code || err.message}).`);
      throw unavailable();
    }
  }
  if (useMemoryFallback) {
    return executeMemoryQuery(sql, params);
  }
  try {
    const p = getPool();
    const [rows] = await p.execute(sql, params);
    return rows;
  } catch (err) {
    // Fall back only when MySQL cannot be reached. A query error (a duplicate
    // key, a bad column) is a real error: writing it to memory would lose data.
    if (!isConnectionError(err)) throw err;
    console.warn(`[Database] MySQL unreachable (${err.code || err.message}). Using memory fallback.`);
    return executeMemoryQuery(sql, params);
  }
}

/** For the health check: connected, in-memory (cleared on restart) or unavailable */
async function status() {
  if (useMemoryFallback) return 'in-memory';
  try {
    await getPool().query('SELECT 1');
    return config.db.required && !ready ? 'unavailable' : 'connected';
  } catch (err) {
    return 'unavailable';
  }
}

async function initializeDatabase() {
  clearTimeout(retryTimer);
  try {
    // Attempt database creation if permission allows (e.g., local Docker), ignore if cloud managed DB
    try {
      const tempConfig = {
        host: config.db.host,
        port: config.db.port,
        user: config.db.user,
        password: config.db.password,
        connectTimeout: 5000,
      };
      if (config.db.ssl) tempConfig.ssl = config.db.ssl;

      const tempConnection = await mysql.createConnection(tempConfig);
      await tempConnection.query(
        `CREATE DATABASE IF NOT EXISTS \`${config.db.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      await tempConnection.end();
    } catch (createErr) {
      // Ignored for cloud databases where database already exists and user lacks CREATE DATABASE privilege
    }


    const p = getPool();
    const connection = await p.getConnection();
    console.log(`[Database] Successfully connected to MySQL at ${config.db.host}:${config.db.port}/${config.db.name}`);
    useMemoryFallback = false;

    try {
      await applySchema(connection);
    } finally {
      connection.release();
    }
    ready = true;
    return true;
  } catch (error) {
    if (config.db.required) {
      // The database may still be waking up: keep trying until it answers
      console.error(`[Database] MySQL unavailable, trying again in ${RETRY_MS / 1000} seconds:`, error.message);
      retryTimer = setTimeout(initializeDatabase, RETRY_MS);
      retryTimer.unref();
      return false;
    }
    console.warn('[Database] MySQL unavailable, running in resilient in-memory mode:', error.message);
    useMemoryFallback = true;
    return true;
  }
}

module.exports = {
  getPool,
  query,
  status,
  initializeDatabase,
};
