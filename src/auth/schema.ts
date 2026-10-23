export const authTables = [
  `CREATE TABLE IF NOT EXISTS users (
    id CHAR(36) PRIMARY KEY, email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL, password_hash VARCHAR(255) NOT NULL,
    role ENUM('customer','seller','administrator','operations','finance','support') NOT NULL DEFAULT 'customer',
    verified BOOLEAN NOT NULL DEFAULT FALSE, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS account_tokens (
    token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, purpose ENUM('verify','reset') NOT NULL,
    expires_at DATETIME(6) NOT NULL, used BOOLEAN NOT NULL DEFAULT FALSE,
    INDEX(user_id), FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at DATETIME(6) NOT NULL, INDEX(user_id), FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS session_tokens (
    token_hash CHAR(64) PRIMARY KEY, session_id CHAR(36) NOT NULL, kind ENUM('access','refresh') NOT NULL,
    expires_at DATETIME(6) NOT NULL, used BOOLEAN NOT NULL DEFAULT FALSE,
    INDEX(session_id), FOREIGN KEY(session_id) REFERENCES auth_sessions(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS addresses (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, recipient VARCHAR(100) NOT NULL,
    phone VARCHAR(24) NOT NULL, line1 VARCHAR(200) NOT NULL, line2 VARCHAR(200) NOT NULL,
    city VARCHAR(80) NOT NULL, state VARCHAR(80) NOT NULL, country CHAR(2) NOT NULL,
    INDEX(user_id), FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS email_jobs (
    id CHAR(36) PRIMARY KEY, payload TEXT NULL, status ENUM('pending','processing','sent','dead') NOT NULL DEFAULT 'pending',
    attempts INT UNSIGNED NOT NULL DEFAULT 0, available_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    lease_until DATETIME(6) NULL, lease_id CHAR(36) NULL, last_error VARCHAR(32) NULL,
    INDEX(status, available_at), INDEX(status, lease_until)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket CHAR(64) PRIMARY KEY, hits INT UNSIGNED NOT NULL, expires_at DATETIME(6) NOT NULL
  ) ENGINE=InnoDB`
];
