const mysql = require('mysql2/promise');
const config = require('./env');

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
const memoryStore = {
  users: [
    {
      id: 1,
      name: 'Demo User',
      email: 'demo@example.com',
      password_hash: '$2a$10$e7ZfHovb5UeG4gHw8fH72eWjA0M1b5K2L9x1n/2kP5bWjA0M1b5K2',
      is_guest: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ],
  conversations: [],
  messages: [],
  usage_logs: [],
  documents: [],
  document_chunks: [],
};

let autoIncrement = {
  users: 2,
  conversations: 1,
  messages: 1,
  usage_logs: 1,
  documents: 1,
  document_chunks: 1,
};

function executeMemoryQuery(sql, params = []) {
  const normalized = sql.trim().replace(/\s+/g, ' ');
  const upper = normalized.toUpperCase();

  if (upper.startsWith('SELECT 1')) {
    return [{ 1: 1 }];
  }

  // Documents and chunks, so uploads and RAG keep working without MySQL
  if (upper.startsWith('INSERT INTO DOCUMENTS')) {
    const id = autoIncrement.documents++;
    const [userId, conversationId, filename, originalFilename, mimeType, filePath, fileSize] = params;
    memoryStore.documents.push({
      id,
      user_id: userId || 1,
      conversation_id: conversationId || null,
      filename,
      original_filename: originalFilename,
      mime_type: mimeType,
      file_path: filePath,
      file_size: fileSize,
      status: 'processed',
      created_at: new Date(Date.now() + id).toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.startsWith('INSERT INTO DOCUMENT_CHUNKS')) {
    const id = autoIncrement.document_chunks++;
    const [documentId, chunkIndex, content, metadata, embedding = null, embeddingModel = null] = params;
    memoryStore.document_chunks.push({
      id,
      document_id: documentId,
      chunk_index: chunkIndex,
      content,
      metadata,
      embedding,
      embedding_model: embeddingModel,
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE DOCUMENT_CHUNKS SET EMBEDDING = ?')) {
    const [embedding, embeddingModel, id] = params;
    const chunk = memoryStore.document_chunks.find((c) => c.id === parseInt(id, 10));
    if (chunk) {
      chunk.embedding = embedding;
      chunk.embedding_model = embeddingModel;
    }
    return { affectedRows: chunk ? 1 : 0 };
  }

  if (upper.includes('FROM DOCUMENT_CHUNKS WHERE DOCUMENT_ID = ?')) {
    const documentId = parseInt(params[0], 10);
    return memoryStore.document_chunks
      .filter((c) => c.document_id === documentId)
      .sort((a, b) => a.chunk_index - b.chunk_index)
      .map((c) => ({ ...c }));
  }

  if (upper.includes('FROM DOCUMENTS WHERE ID = ? LIMIT 1') && !upper.startsWith('SELECT FILE_PATH')) {
    const id = parseInt(params[0], 10);
    const doc = memoryStore.documents.find((d) => d.id === id);
    return doc ? [{ ...doc }] : [];
  }

  if (upper.startsWith('SELECT FILE_PATH FROM DOCUMENTS WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const doc = memoryStore.documents.find((d) => d.id === id);
    return doc ? [{ file_path: doc.file_path }] : [];
  }

  if (upper.includes('FROM DOCUMENTS WHERE USER_ID = ?')) {
    const userId = parseInt(params[0], 10);
    const conversationId = params.length > 1 ? parseInt(params[1], 10) : null;
    return memoryStore.documents
      .filter((d) => d.user_id === userId)
      .filter((d) => conversationId === null || d.conversation_id === null || d.conversation_id === conversationId)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((d) => ({ ...d }));
  }

  if (upper.startsWith('DELETE FROM DOCUMENTS WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const before = memoryStore.documents.length;
    memoryStore.documents = memoryStore.documents.filter((d) => d.id !== id);
    memoryStore.document_chunks = memoryStore.document_chunks.filter((c) => c.document_id !== id);
    return { affectedRows: before - memoryStore.documents.length };
  }

  if (upper.startsWith('INSERT INTO CONVERSATIONS')) {
    const id = autoIncrement.conversations++;
    const [userId, title, provider, model, externalConversationId] = params;
    const now = new Date().toISOString();
    const conv = {
      id,
      user_id: userId || 1,
      title: title || 'New Conversation',
      provider: provider || 'openrouter',
      model: model || 'openai/gpt-4o',
      external_conversation_id: externalConversationId || null,
      created_at: now,
      updated_at: now,
    };
    memoryStore.conversations.push(conv);
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.includes('FROM CONVERSATIONS') && upper.includes('WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const conv = memoryStore.conversations.find((c) => c.id === id);
    return conv ? [{ ...conv }] : [];
  }

  if (upper.includes('FROM CONVERSATIONS') && upper.includes('WHERE C.USER_ID = ?')) {
    const userId = parseInt(params[0], 10);
    return memoryStore.conversations
      .filter((c) => c.user_id === userId)
      .map((c) => {
        const msgs = memoryStore.messages.filter((m) => m.conversation_id === c.id);
        const lastMsg = msgs[msgs.length - 1];
        return {
          ...c,
          message_count: msgs.length,
          last_message_at: lastMsg ? lastMsg.created_at : c.updated_at,
        };
      })
      .sort((a, b) => new Date(b.last_message_at || b.updated_at) - new Date(a.last_message_at || a.updated_at));
  }

  if (upper.startsWith('UPDATE CONVERSATIONS SET')) {
    const id = parseInt(params[params.length - 1], 10);
    const conv = memoryStore.conversations.find((c) => c.id === id);
    if (conv) {
      if (normalized.includes('title = ?')) {
        conv.title = params[0];
      }
      conv.updated_at = new Date().toISOString();
    }
    return { affectedRows: conv ? 1 : 0 };
  }

  if (upper.startsWith('DELETE FROM CONVERSATIONS WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const idx = memoryStore.conversations.findIndex((c) => c.id === id);
    if (idx !== -1) {
      memoryStore.conversations.splice(idx, 1);
      memoryStore.messages = memoryStore.messages.filter((m) => m.conversation_id !== id);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('INSERT INTO MESSAGES')) {
    const id = autoIncrement.messages++;
    const [conversationId, role, content, provider, model, usageJson] = params;
    const msg = {
      id,
      conversation_id: parseInt(conversationId, 10),
      role,
      content,
      provider,
      model,
      token_usage: usageJson,
      created_at: new Date().toISOString(),
    };
    memoryStore.messages.push(msg);
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.startsWith('SELECT * FROM MESSAGES WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const msg = memoryStore.messages.find((m) => m.id === id);
    return msg ? [{ ...msg }] : [];
  }

  if (upper.includes('FROM MESSAGES') && upper.includes('WHERE CONVERSATION_ID = ?')) {
    const convId = parseInt(params[0], 10);
    let msgs = memoryStore.messages.filter((m) => m.conversation_id === convId);
    if (upper.includes('LIMIT ?')) {
      const limit = parseInt(params[1], 10) || 20;
      msgs = msgs.slice(-limit);
    }
    return msgs.map((m) => ({ ...m }));
  }

  if (upper.startsWith('INSERT INTO USAGE_LOGS')) {
    const id = autoIncrement.usage_logs++;
    const [userId, conversationId, provider, model, inputTokens, outputTokens, totalTokens, task = 'chat', costUsd = null, estimated = 0] =
      params;
    memoryStore.usage_logs.push({
      task,
      cost_usd: costUsd,
      estimated: estimated ? 1 : 0,
      id,
      user_id: userId,
      conversation_id: conversationId,
      provider,
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: totalTokens,
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.includes('FROM USAGE_LOGS WHERE USER_ID = ? AND CREATED_AT >= ?')) {
    const userId = parseInt(params[0], 10);
    const since = new Date(params[1]).getTime();
    return memoryStore.usage_logs
      .filter((l) => l.user_id === userId && new Date(l.created_at).getTime() >= since)
      .map((l) => ({ ...l }));
  }

  if (upper.includes('FROM USAGE_LOGS') && upper.includes('GROUP BY PROVIDER')) {
    const userId = parseInt(params[0], 10);
    const logs = memoryStore.usage_logs.filter((l) => l.user_id === userId);
    const groups = {};
    for (const log of logs) {
      if (!groups[log.provider]) {
        groups[log.provider] = {
          provider: log.provider,
          total_requests: 0,
          sum_input_tokens: 0,
          sum_output_tokens: 0,
          sum_total_tokens: 0,
        };
      }
      groups[log.provider].total_requests += 1;
      groups[log.provider].sum_input_tokens += log.input_tokens || 0;
      groups[log.provider].sum_output_tokens += log.output_tokens || 0;
      groups[log.provider].sum_total_tokens += log.total_tokens || 0;
    }
    return Object.values(groups);
  }

  if (upper.startsWith('INSERT INTO USERS')) {
    const [name, email, passwordHash, isGuest = 0] = params;
    if (memoryStore.users.some((u) => u.email === email)) {
      const err = new Error(`Duplicate entry '${email}' for key 'users.email'`);
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    const id = autoIncrement.users++;
    const now = new Date().toISOString();
    memoryStore.users.push({ id, name, email, password_hash: passwordHash, is_guest: isGuest ? 1 : 0, created_at: now, updated_at: now });
    return { insertId: id, affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE USERS SET NAME = ?, EMAIL = ?, PASSWORD_HASH = ?, IS_GUEST = ? WHERE ID = ?')) {
    const [name, email, passwordHash, isGuest, id] = params;
    const user = memoryStore.users.find((u) => u.id === parseInt(id, 10));
    if (user) Object.assign(user, { name, email, password_hash: passwordHash, is_guest: isGuest ? 1 : 0, updated_at: new Date().toISOString() });
    return { affectedRows: user ? 1 : 0 };
  }

  if (upper.includes('FROM USERS WHERE ID = ?')) {
    const id = parseInt(params[0], 10);
    const user = memoryStore.users.find((u) => u.id === id);
    return user ? [{ ...user }] : [];
  }

  if (upper.includes('FROM USERS WHERE EMAIL = ?')) {
    const email = params[0];
    const user = memoryStore.users.find((u) => u.email === email);
    return user ? [{ ...user }] : [];
  }

  if (upper.includes('LIKE ?')) {
    const userId = parseInt(params[0], 10);
    const term = (params[1] || '').replace(/%/g, '').toLowerCase();
    return memoryStore.conversations.filter(
      (c) =>
        c.user_id === userId &&
        (c.title.toLowerCase().includes(term) ||
          memoryStore.messages.some((m) => m.conversation_id === c.id && String(m.content).toLowerCase().includes(term)))
    );
  }

  return [];
}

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

/**
 * Adds columns that a table made by an older version lacks.
 * MySQL 8 has no ADD COLUMN IF NOT EXISTS, so read information_schema first.
 */
async function addMissingColumns(connection, table, columns) {
  const [rows] = await connection.query(
    'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
    [table]
  );
  const existing = new Set(rows.map((r) => String(r.name || r.COLUMN_NAME).toLowerCase()));
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name.toLowerCase())) {
      await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${name}\` ${definition}`);
      console.log(`[Database] Added column ${table}.${name}`);
    }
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

    // Create users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        is_guest TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create conversations table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL DEFAULT 'New Conversation',
        provider VARCHAR(50) NOT NULL DEFAULT 'openrouter',
        model VARCHAR(100) NOT NULL DEFAULT 'openai/gpt-4o',
        external_conversation_id VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user_id (user_id),
        INDEX idx_created_at (created_at),
        CONSTRAINT fk_conversations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create messages table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        conversation_id INT NOT NULL,
        role ENUM('user', 'assistant', 'system') NOT NULL,
        content MEDIUMTEXT NOT NULL,
        provider VARCHAR(50) NOT NULL,
        model VARCHAR(100) NOT NULL,
        token_usage JSON NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_conv_id (conversation_id),
        INDEX idx_role (role),
        CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create provider_configs table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS provider_configs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        provider_name VARCHAR(50) NOT NULL,
        model_name VARCHAR(100) NOT NULL,
        enabled BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_provider_model (provider_name, model_name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create usage_logs table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS usage_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        conversation_id INT NULL,
        provider VARCHAR(50) NOT NULL,
        model VARCHAR(100) NOT NULL,
        input_tokens INT DEFAULT 0,
        output_tokens INT DEFAULT 0,
        total_tokens INT DEFAULT 0,
        task VARCHAR(30) NOT NULL DEFAULT 'chat',
        cost_usd DECIMAL(14,6) NULL,
        estimated TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_usage_user (user_id),
        INDEX idx_usage_provider (provider),
        CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT fk_usage_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create documents table for RAG
    await connection.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL DEFAULT 1,
        conversation_id INT NULL,
        filename VARCHAR(255) NOT NULL,
        original_filename VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        file_path VARCHAR(500) NOT NULL,
        file_size INT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'processed',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_doc_user (user_id),
        INDEX idx_doc_conv (conversation_id),
        CONSTRAINT fk_doc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_doc_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create document_chunks table for RAG metadata
    await connection.query(`
      CREATE TABLE IF NOT EXISTS document_chunks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        document_id INT NOT NULL,
        chunk_index INT NOT NULL,
        content MEDIUMTEXT NOT NULL,
        metadata JSON NULL,
        embedding MEDIUMTEXT NULL,
        embedding_model VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_chunk_doc (document_id),
        CONSTRAINT fk_chunk_doc FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Columns added after the first release: add them to tables made by older versions
    await addMissingColumns(connection, 'users', {
      is_guest: 'TINYINT(1) NOT NULL DEFAULT 0',
    });
    await addMissingColumns(connection, 'usage_logs', {
      task: "VARCHAR(30) NOT NULL DEFAULT 'chat'",
      cost_usd: 'DECIMAL(14,6) NULL',
      estimated: 'TINYINT(1) NOT NULL DEFAULT 0',
    });
    await addMissingColumns(connection, 'document_chunks', {
      embedding: 'MEDIUMTEXT NULL',
      embedding_model: 'VARCHAR(100) NULL',
    });

    // Ensure default demo user exists
    const [users] = await connection.query('SELECT id FROM users WHERE id = 1 LIMIT 1');
    if (users.length === 0) {
      await connection.query(`
        INSERT INTO users (id, name, email, password_hash)
        VALUES (1, 'Demo User', 'demo@example.com', '$2a$10$e7ZfHovb5UeG4gHw8fH72eWjA0M1b5K2L9x1n/2kP5bWjA0M1b5K2')
      `);
      console.log('[Database] Seeded initial demo user (id: 1, email: demo@example.com)');
    }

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
