export const earningsTables=[
  `CREATE TABLE IF NOT EXISTS finance_mutex (id TINYINT PRIMARY KEY) ENGINE=InnoDB`,
  `INSERT IGNORE INTO finance_mutex(id) VALUES (1)`,
  `CREATE TABLE IF NOT EXISTS commission_versions (
    version INT UNSIGNED PRIMARY KEY, seller_bps SMALLINT UNSIGNED NOT NULL, actor_id CHAR(36) NULL,
    created_at DATETIME(6) NOT NULL, FOREIGN KEY(actor_id) REFERENCES users(id), CHECK(seller_bps<=10000)
  ) ENGINE=InnoDB`,
  `INSERT IGNORE INTO commission_versions(version,seller_bps,created_at) VALUES (1,1000,UTC_TIMESTAMP(6))`,
  `CREATE TABLE IF NOT EXISTS seller_banks (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, provider VARCHAR(20) NOT NULL,
    version INT UNSIGNED NOT NULL, request_hash CHAR(64) NOT NULL, operation_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    payload TEXT NOT NULL, last_four CHAR(4) NOT NULL, bank_code VARCHAR(12) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'pending', name_matches BOOLEAN NOT NULL DEFAULT FALSE,
    recipient_code VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NULL, is_current BOOLEAN NOT NULL DEFAULT TRUE,
    approved_by CHAR(36) NULL, created_at DATETIME(6) NOT NULL,
    UNIQUE(seller_id,operation_key), FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(approved_by) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payouts (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, bank_id CHAR(36) NOT NULL, provider VARCHAR(20) NOT NULL,
    reference VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, operation_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64) NOT NULL, amount_minor BIGINT UNSIGNED NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'requested',
    requested_by CHAR(36) NOT NULL, approved_by CHAR(36) NULL, version INT UNSIGNED NOT NULL DEFAULT 1,
    submitted BOOLEAN NOT NULL DEFAULT FALSE, settled BOOLEAN NOT NULL DEFAULT FALSE, restored BOOLEAN NOT NULL DEFAULT FALSE,
    transfer_code VARCHAR(80) NULL UNIQUE, review_reason VARCHAR(40) NULL,
    next_check_at DATETIME(6) NOT NULL, lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL, attempts INT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL, UNIQUE(requested_by,operation_key),
    FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(bank_id) REFERENCES seller_banks(id),
    FOREIGN KEY(requested_by) REFERENCES users(id), FOREIGN KEY(approved_by) REFERENCES users(id),
    CHECK(amount_minor BETWEEN 100000 AND 50000000), INDEX(status,next_check_at,lease_until)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payout_allocations (
    payout_id CHAR(36) NOT NULL, suborder_id CHAR(36) NOT NULL, amount_minor BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY(payout_id,suborder_id), FOREIGN KEY(payout_id) REFERENCES payouts(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS earnings_entries (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, suborder_id CHAR(36) NULL, payout_id CHAR(36) NULL,
    source_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, kind VARCHAR(32) NOT NULL, provider VARCHAR(20) NOT NULL,
    seller_delta_minor BIGINT NOT NULL, gross_minor BIGINT NOT NULL DEFAULT 0, commission_minor BIGINT NOT NULL DEFAULT 0,
    delivery_minor BIGINT NOT NULL DEFAULT 0, recovery_delta_minor BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL, FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id),
    FOREIGN KEY(payout_id) REFERENCES payouts(id), CHECK(ABS(seller_delta_minor)<=9007199254740991)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS earnings_recoveries (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, refund_id CHAR(36) NOT NULL UNIQUE,
    target_minor BIGINT UNSIGNED NOT NULL DEFAULT 0, automatic_minor BIGINT UNSIGNED NOT NULL DEFAULT 0, approved_minor BIGINT UNSIGNED NOT NULL DEFAULT 0,
    external_rejected BOOLEAN NOT NULL DEFAULT FALSE, version INT UNSIGNED NOT NULL DEFAULT 1,
    approved_by CHAR(36) NULL, created_at DATETIME(6) NOT NULL,
    FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(refund_id) REFERENCES refund_ledger(refund_id), FOREIGN KEY(approved_by) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS earnings_offsets (
    id CHAR(36) PRIMARY KEY, recovery_id CHAR(36) NOT NULL, suborder_id CHAR(36) NOT NULL,
    amount_minor BIGINT UNSIGNED NOT NULL, released_minor BIGINT UNSIGNED NOT NULL DEFAULT 0, version INT UNSIGNED NOT NULL DEFAULT 1,
    FOREIGN KEY(recovery_id) REFERENCES earnings_recoveries(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id), CHECK(released_minor<=amount_minor)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payout_events (
    id CHAR(36) PRIMARY KEY, payout_id CHAR(36) NULL, bank_id CHAR(36) NULL, recovery_id CHAR(36) NULL,
    event_code VARCHAR(40) NOT NULL, actor_id CHAR(36) NULL, details TEXT NOT NULL, email_job_id CHAR(36) NULL UNIQUE,
    created_at DATETIME(6) NOT NULL, FOREIGN KEY(payout_id) REFERENCES payouts(id), FOREIGN KEY(bank_id) REFERENCES seller_banks(id),
    FOREIGN KEY(recovery_id) REFERENCES earnings_recoveries(id), FOREIGN KEY(actor_id) REFERENCES users(id), FOREIGN KEY(email_job_id) REFERENCES email_jobs(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS fake_transfers (
    reference VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, recipient_code VARCHAR(80) NOT NULL,
    amount_minor BIGINT UNSIGNED NOT NULL, transfer_code VARCHAR(80) NOT NULL UNIQUE, status VARCHAR(24) NOT NULL DEFAULT 'success'
  ) ENGINE=InnoDB`
];
export const earningsCleanup=['payout_events','earnings_offsets','earnings_recoveries','earnings_entries','payout_allocations','fake_transfers','payouts','seller_banks','commission_versions'];
