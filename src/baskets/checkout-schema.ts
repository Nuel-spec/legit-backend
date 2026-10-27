export const checkoutDefaults = [
  `INSERT INTO checkout_settings(id,ngn_minor_per_usd) VALUES (1,NULL) ON DUPLICATE KEY UPDATE id=id`,
  `INSERT INTO delivery_options(id,code,kind,name,city,address,fee_minor,estimate,active) VALUES
    ('12121212-1212-4212-8212-121212121212','ikeja','delivery','Sample Ikeja','Ikeja',NULL,500000,'Sample zone; estimate to be confirmed',TRUE),
    ('13131313-1313-4313-8313-131313131313','lekki','delivery','Sample Lekki','Lekki',NULL,500000,'Sample zone; estimate to be confirmed',TRUE),
    ('14141414-1414-4414-8414-141414141414','surulere','delivery','Sample Surulere','Surulere',NULL,500000,'Sample zone; estimate to be confirmed',TRUE),
    ('15151515-1515-4515-8515-151515151515','lagos-island','delivery','Sample Lagos Island','Lagos Island',NULL,500000,'Sample zone; estimate to be confirmed',TRUE),
    ('16161616-1616-4616-8616-161616161616','sample-pickup','pickup','Sample Lagos pickup - not configured','Ikeja',NULL,NULL,'Address and fee pending',FALSE)
    ON DUPLICATE KEY UPDATE id=id`
];

export const checkoutTables = [
  `CREATE TABLE IF NOT EXISTS basket_items (
    basket_id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL, quantity SMALLINT UNSIGNED NOT NULL,
    price_minor BIGINT UNSIGNED NOT NULL, PRIMARY KEY(basket_id,product_id),
    FOREIGN KEY(basket_id) REFERENCES baskets(id), FOREIGN KEY(product_id) REFERENCES products(id),
    CHECK(quantity BETWEEN 1 AND 99), CHECK(price_minor BETWEEN 1 AND 1000000000000)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS basket_operations (
    basket_id CHAR(36) NOT NULL, operation_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash CHAR(64) NOT NULL, result_json MEDIUMTEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY(basket_id,operation_key), FOREIGN KEY(basket_id) REFERENCES baskets(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS basket_merges (
    source_basket_id CHAR(36) PRIMARY KEY, target_basket_id CHAR(36) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(source_basket_id) REFERENCES baskets(id), FOREIGN KEY(target_basket_id) REFERENCES baskets(id),
    CHECK(source_basket_id<>target_basket_id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS delivery_options (
    id CHAR(36) PRIMARY KEY, code VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    kind ENUM('delivery','pickup') NOT NULL, name VARCHAR(150) NOT NULL, city VARCHAR(80) NOT NULL,
    address VARCHAR(500) NULL, fee_minor BIGINT UNSIGNED NULL, estimate VARCHAR(150) NOT NULL,
    active BOOLEAN NOT NULL, version INT UNSIGNED NOT NULL DEFAULT 1,
    CHECK(fee_minor IS NULL OR fee_minor<=1000000000000),
    CHECK(active=FALSE OR (fee_minor IS NOT NULL AND (kind='delivery' OR address IS NOT NULL)))
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS checkout_settings (
    id TINYINT UNSIGNED PRIMARY KEY, ngn_minor_per_usd BIGINT UNSIGNED NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1, updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CHECK(id=1), CHECK(ngn_minor_per_usd IS NULL OR ngn_minor_per_usd BETWEEN 1 AND 1000000000000)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS checkout_quotes (
    id CHAR(36) PRIMARY KEY, basket_id CHAR(36) NOT NULL, basket_version INT UNSIGNED NOT NULL,
    option_id CHAR(36) NOT NULL, snapshot MEDIUMTEXT NOT NULL, expires_at DATETIME(6) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(basket_id) REFERENCES baskets(id), FOREIGN KEY(option_id) REFERENCES delivery_options(id),
    INDEX(basket_id,id), INDEX(expires_at)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS checkout_audit (
    id CHAR(36) PRIMARY KEY, actor_id CHAR(36) NOT NULL, action_code VARCHAR(32) NOT NULL,
    resource_id CHAR(36) NOT NULL, resource_version INT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  ...checkoutDefaults
];
