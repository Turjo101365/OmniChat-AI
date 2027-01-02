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

/** Creates the tables, adds columns that are missing and makes sure that the demo user exists */
async function applySchema(connection) {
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

  // Uploaded files in parts of 1 MB (services/langchain/fileStore.js)
  await connection.query(`
    CREATE TABLE IF NOT EXISTS document_files (
      document_id INT NOT NULL,
      part INT NOT NULL,
      data MEDIUMBLOB NOT NULL,
      PRIMARY KEY (document_id, part),
      CONSTRAINT fk_file_doc FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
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
}

module.exports = { applySchema };
