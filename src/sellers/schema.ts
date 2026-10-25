export const sellerTables = [
  `CREATE TABLE IF NOT EXISTS sellers (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL UNIQUE,
    seller_type ENUM('individual','business') NOT NULL, display_name VARCHAR(100) NOT NULL,
    business_name VARCHAR(150) NULL, phone VARCHAR(24) NOT NULL,
    status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
    identity_status ENUM('not_started') NOT NULL DEFAULT 'not_started',
    version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(user_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS seller_decisions (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NOT NULL, actor_id CHAR(36) NOT NULL,
    from_status ENUM('pending','approved','rejected','suspended') NOT NULL,
    to_status ENUM('pending','approved','rejected','suspended') NOT NULL,
    reason_code ENUM('manual_review','incomplete_profile','policy_violation','seller_request') NOT NULL,
    seller_version INT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(seller_id,seller_version), FOREIGN KEY(seller_id) REFERENCES sellers(id),
    FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`
];
