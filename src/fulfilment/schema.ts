export const fulfilmentTables=[
  `CREATE TABLE IF NOT EXISTS fulfilment_portions (
    suborder_id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'paid', version INT UNSIGNED NOT NULL DEFAULT 1,
    completed_at DATETIME(6) NULL, estimate VARCHAR(200) NULL,
    FOREIGN KEY(suborder_id) REFERENCES order_suborders(id), FOREIGN KEY(order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS return_requests (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL, suborder_id CHAR(36) NULL,
    operation_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, request_hash CHAR(64) NOT NULL,
    kind VARCHAR(20) NOT NULL, reason VARCHAR(32) NOT NULL, exception_reason VARCHAR(200) NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'requested', version INT UNSIGNED NOT NULL DEFAULT 1,
    amount_minor BIGINT UNSIGNED NOT NULL DEFAULT 0, delivery_minor BIGINT UNSIGNED NOT NULL DEFAULT 0,
    commission_minor BIGINT UNSIGNED NOT NULL DEFAULT 0, seller_net_minor BIGINT UNSIGNED NOT NULL DEFAULT 0,
    approved_by CHAR(36) NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(order_id,operation_key), FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id),
    FOREIGN KEY(approved_by) REFERENCES users(id), CHECK(amount_minor<=9007199254740991)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS return_lines (
    request_id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL, quantity SMALLINT UNSIGNED NOT NULL,
    item_minor BIGINT UNSIGNED NOT NULL, restocked BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY(request_id,product_id), FOREIGN KEY(request_id) REFERENCES return_requests(id), FOREIGN KEY(product_id) REFERENCES products(id),
    CHECK(quantity BETWEEN 1 AND 99)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS refund_intents (
    id CHAR(36) PRIMARY KEY, request_id CHAR(36) NOT NULL UNIQUE, payment_id CHAR(36) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'approved', provider_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
    next_check_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), lease_id CHAR(36) NULL, lease_until DATETIME(6) NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0, review_reason VARCHAR(40) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(request_id) REFERENCES return_requests(id), FOREIGN KEY(payment_id) REFERENCES payments(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS refund_ledger (
    refund_id CHAR(36) PRIMARY KEY, request_id CHAR(36) NOT NULL UNIQUE, payment_id CHAR(36) NOT NULL,
    amount_minor BIGINT UNSIGNED NOT NULL, delivery_minor BIGINT UNSIGNED NOT NULL,
    commission_minor BIGINT UNSIGNED NOT NULL, seller_net_minor BIGINT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(refund_id) REFERENCES refund_intents(id), FOREIGN KEY(request_id) REFERENCES return_requests(id),
    FOREIGN KEY(payment_id) REFERENCES payments(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS fulfilment_events (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL, suborder_id CHAR(36) NULL, request_id CHAR(36) NULL,
    event_code VARCHAR(40) NOT NULL, actor_id CHAR(36) NULL, details TEXT NOT NULL,
    email_job_id CHAR(36) NULL UNIQUE, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id),
    FOREIGN KEY(request_id) REFERENCES return_requests(id), FOREIGN KEY(actor_id) REFERENCES users(id),
    FOREIGN KEY(email_job_id) REFERENCES email_jobs(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS finance_recoveries (
    refund_id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, amount_minor BIGINT UNSIGNED NOT NULL,
    recorded_by CHAR(36) NOT NULL, reason VARCHAR(200) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'open',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), FOREIGN KEY(refund_id) REFERENCES refund_ledger(refund_id),
    FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(recorded_by) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS fake_refunds (
    intent_id CHAR(36) PRIMARY KEY, provider_id VARCHAR(20) NOT NULL UNIQUE, reference VARCHAR(80) NOT NULL,
    amount_minor BIGINT UNSIGNED NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'processed',
    FOREIGN KEY(intent_id) REFERENCES refund_intents(id)
  ) ENGINE=InnoDB`
];
export const fulfilmentCleanup=['finance_recoveries','fulfilment_events','refund_ledger','fake_refunds','refund_intents','return_lines','return_requests','fulfilment_portions'];
