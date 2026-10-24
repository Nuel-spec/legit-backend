export const catalogueTables = [
  `CREATE TABLE IF NOT EXISTS categories (
    id CHAR(36) PRIMARY KEY, name VARCHAR(100) NOT NULL, slug VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE, version INT UNSIGNED NOT NULL DEFAULT 1
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS products (
    id CHAR(36) PRIMARY KEY, seller_id CHAR(36) NULL, created_by CHAR(36) NOT NULL,
    creation_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, creation_hash CHAR(64) NOT NULL,
    category_id CHAR(36) NOT NULL, name VARCHAR(150) NOT NULL, description TEXT NOT NULL,
    price_minor BIGINT UNSIGNED NOT NULL, brand VARCHAR(80) NOT NULL, colour VARCHAR(80) NOT NULL, size_metadata VARCHAR(80) NOT NULL,
    stock INT UNSIGNED NOT NULL DEFAULT 0, low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 0,
    published BOOLEAN NOT NULL DEFAULT FALSE, paid_units_sold BIGINT UNSIGNED NOT NULL DEFAULT 0,
    version INT UNSIGNED NOT NULL DEFAULT 1, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE(created_by,creation_key),
    INDEX(category_id,published), INDEX(published,price_minor,id), INDEX(published,created_at,id), INDEX(seller_id,id),
    FOREIGN KEY(seller_id) REFERENCES sellers(id), FOREIGN KEY(created_by) REFERENCES users(id),
    FOREIGN KEY(category_id) REFERENCES categories(id),
    CHECK(price_minor BETWEEN 1 AND 1000000000000), CHECK(stock<=1000000000),
    CHECK(low_stock_threshold<=1000000000), CHECK(paid_units_sold<=9007199254740991)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS product_images (
    id CHAR(36) PRIMARY KEY, product_id CHAR(36) NOT NULL, alt VARCHAR(150) NOT NULL,
    mime VARCHAR(32) NOT NULL, byte_size INT UNSIGNED NOT NULL, width INT UNSIGNED NOT NULL, height INT UNSIGNED NOT NULL,
    content_hash CHAR(64) NOT NULL, content MEDIUMBLOB NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id), INDEX(product_id,id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS stock_adjustments (
    id CHAR(36) PRIMARY KEY, product_id CHAR(36) NOT NULL, actor_id CHAR(36) NOT NULL,
    idempotency_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, request_hash CHAR(64) NOT NULL,
    delta INT NOT NULL, stock_before INT UNSIGNED NOT NULL, stock_after INT UNSIGNED NOT NULL, resulting_version INT UNSIGNED NOT NULL,
    reason_code ENUM('restock','correction','damage') NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(product_id,idempotency_key), FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS catalogue_audit (
    id CHAR(36) PRIMARY KEY, product_id CHAR(36) NULL, category_id CHAR(36) NULL, actor_id CHAR(36) NOT NULL,
    action_code VARCHAR(32) NOT NULL, resource_version INT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(category_id) REFERENCES categories(id),
    FOREIGN KEY(actor_id) REFERENCES users(id), INDEX(product_id,created_at)
  ) ENGINE=InnoDB`
];

// Guarded callers use this order only in the disposable test schema.
export const catalogueCleanup = ['stock_adjustments', 'product_images', 'catalogue_audit', 'products', 'categories'];
