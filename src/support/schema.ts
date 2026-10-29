export const supportTables=[
  `CREATE TABLE IF NOT EXISTS support_threads (
    id CHAR(36) PRIMARY KEY, owner_id CHAR(36) NOT NULL, assigned_to CHAR(36) NULL,
    client_id CHAR(36) NOT NULL, request_hash CHAR(64) NOT NULL, subject VARCHAR(150) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'open', version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE(owner_id,client_id),
    FOREIGN KEY(owner_id) REFERENCES users(id), FOREIGN KEY(assigned_to) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_messages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, thread_id CHAR(36) NOT NULL, author_id CHAR(36) NOT NULL,
    client_id CHAR(36) NOT NULL, request_hash CHAR(64) NOT NULL, payload TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE(thread_id,author_id,client_id),
    FOREIGN KEY(thread_id) REFERENCES support_threads(id), FOREIGN KEY(author_id) REFERENCES users(id), INDEX(thread_id,id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_outbox (
    id CHAR(36) PRIMARY KEY, thread_id CHAR(36) NOT NULL, message_id BIGINT UNSIGNED NOT NULL UNIQUE,
    status VARCHAR(12) NOT NULL DEFAULT 'pending', lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0, FOREIGN KEY(thread_id) REFERENCES support_threads(id),
    FOREIGN KEY(message_id) REFERENCES support_messages(id), INDEX(status,lease_until)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_audit (
    id CHAR(36) PRIMARY KEY, thread_id CHAR(36) NOT NULL, actor_id CHAR(36) NOT NULL, action_code VARCHAR(20) NOT NULL,
    resource_version INT UNSIGNED NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(thread_id) REFERENCES support_threads(id), FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS notification_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NOT NULL, order_id CHAR(36) NOT NULL,
    source_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, event_code VARCHAR(40) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'pending', lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(order_id) REFERENCES orders(id), INDEX(user_id,id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS email_delivery_attempts (
    job_id CHAR(36) NOT NULL, attempt INT UNSIGNED NOT NULL, lease_id CHAR(36) NOT NULL,
    status VARCHAR(32) NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY(job_id,attempt)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS marketing_preferences (
    user_id CHAR(36) PRIMARY KEY, opted_in BOOLEAN NOT NULL DEFAULT FALSE, suppressed BOOLEAN NOT NULL DEFAULT FALSE,
    version INT UNSIGNED NOT NULL DEFAULT 1, consent_version VARCHAR(40) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE, token_cipher TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS marketing_campaigns (
    id CHAR(36) PRIMARY KEY, created_by CHAR(36) NOT NULL, client_id CHAR(36) NOT NULL, request_hash CHAR(64) NOT NULL,
    payload TEXT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'draft', version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE(created_by,client_id), FOREIGN KEY(created_by) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS marketing_deliveries (
    id CHAR(36) PRIMARY KEY, campaign_id CHAR(36) NOT NULL, user_id CHAR(36) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'queued', attempts INT UNSIGNED NOT NULL DEFAULT 0,
    lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL, available_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(campaign_id,user_id), FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns(id), FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS marketing_audit (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NULL, campaign_id CHAR(36) NULL, actor_id CHAR(36) NULL,
    action_code VARCHAR(32) NOT NULL, consent_version VARCHAR(40) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns(id), FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`
];
export const supportCleanup=['marketing_audit','marketing_deliveries','marketing_campaigns','marketing_preferences','email_delivery_attempts',
  'notification_events','support_audit','support_outbox','support_messages','support_threads'];
