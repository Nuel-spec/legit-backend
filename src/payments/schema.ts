export const paymentTables = [
  `ALTER TABLE orders MODIFY COLUMN status ENUM('pending_payment','cancelled','failed','expired','paid') NOT NULL DEFAULT 'pending_payment'`,
  `ALTER TABLE inventory_reservations MODIFY COLUMN state ENUM('active','released','consumed') NOT NULL DEFAULT 'active'`,
  `CREATE TABLE IF NOT EXISTS payments (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL UNIQUE, reference VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    init_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, request_hash CHAR(64) NOT NULL,
    provider ENUM('fake','paystack_test','paystack_live') NOT NULL, amount_minor BIGINT UNSIGNED NOT NULL,
    email_cipher TEXT NOT NULL, status ENUM('initializing','pending','paid','review') NOT NULL DEFAULT 'initializing',
    authorization_url VARCHAR(500) NULL, provider_transaction_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
    review_reason VARCHAR(40) NULL, next_check_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL, checks INT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(order_id) REFERENCES orders(id), CHECK(amount_minor BETWEEN 1 AND 9007199254740991),
    INDEX(status,next_check_at,lease_until)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payment_receipts (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL UNIQUE, payment_id CHAR(36) NOT NULL UNIQUE,
    snapshot MEDIUMTEXT NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(payment_id) REFERENCES payments(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payment_ledger (
    id CHAR(36) PRIMARY KEY, payment_id CHAR(36) NOT NULL UNIQUE, order_id CHAR(36) NOT NULL UNIQUE,
    amount_minor BIGINT UNSIGNED NOT NULL, currency CHAR(3) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(payment_id) REFERENCES payments(id), FOREIGN KEY(order_id) REFERENCES orders(id),
    CHECK(currency='NGN'), CHECK(amount_minor BETWEEN 1 AND 9007199254740991)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payment_email_jobs (
    payment_id CHAR(36) PRIMARY KEY, email_job_id CHAR(36) NOT NULL UNIQUE,
    FOREIGN KEY(payment_id) REFERENCES payments(id), FOREIGN KEY(email_job_id) REFERENCES email_jobs(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payment_webhooks (
    payload_hash CHAR(64) PRIMARY KEY, reference VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NULL,
    event_code VARCHAR(80) NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX(reference)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS fake_payment_transactions (
    reference VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, order_id CHAR(36) NOT NULL,
    amount_minor BIGINT UNSIGNED NOT NULL, email_cipher TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), FOREIGN KEY(order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB`
];
export const paymentObservationTables=[
  `CREATE TABLE IF NOT EXISTS payment_observations (
    id CHAR(36) PRIMARY KEY, payment_id CHAR(36) NOT NULL, observation_hash CHAR(64) NOT NULL,
    snapshot MEDIUMTEXT NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(payment_id,observation_hash), FOREIGN KEY(payment_id) REFERENCES payments(id)
  ) ENGINE=InnoDB`
];
export const paymentCleanup=['payment_observations','payment_email_jobs','payment_ledger','payment_receipts','payment_webhooks','fake_payment_transactions','payments'];
