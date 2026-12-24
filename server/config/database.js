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
    pool = mysql.createPool(poolConfig);
  }
  return pool;
}

let useMemoryFallback = false;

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

async function query(sql, params = []) {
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
    if (!CONNECTION_ERRORS.has(err.code) && !err.fatal) throw err;
    console.warn(`[Database] MySQL unreachable (${err.code || err.message}). Using memory fallback.`);
    return executeMemoryQuery(sql, params);
  }
}

async function initializeDatabase() {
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

    await applySchema(connection);

    if (connection) {
      connection.release();
    }
    return true;
  } catch (error) {
    console.warn('[Database] MySQL unavailable, running in resilient in-memory mode:', error.message);
    useMemoryFallback = true;
    return true;
  }
}

module.exports = {
  getPool,
  query,
  initializeDatabase,
};
