export const merchandisingTables = [
  `CREATE TABLE IF NOT EXISTS product_reviews (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL, order_id CHAR(36) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL, body TEXT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'pending',
    version INT UNSIGNED NOT NULL DEFAULT 1, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE(user_id,product_id),
    FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(product_id) REFERENCES products(id),
    FOREIGN KEY(order_id) REFERENCES orders(id), CHECK(rating BETWEEN 1 AND 5), INDEX(product_id,status,id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS banners (
    id CHAR(36) PRIMARY KEY, title VARCHAR(150) NOT NULL, body VARCHAR(500) NOT NULL,
    image_id CHAR(36) NOT NULL, target_type VARCHAR(12) NOT NULL, target_id CHAR(36) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'draft', starts_at DATETIME(6) NULL, ends_at DATETIME(6) NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(image_id) REFERENCES product_images(id), INDEX(status,id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS merchandising_audit (
    id CHAR(36) PRIMARY KEY, actor_id CHAR(36) NOT NULL, review_id CHAR(36) NULL, banner_id CHAR(36) NULL,
    action_code VARCHAR(32) NOT NULL, reason_code VARCHAR(32) NULL, resource_version INT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(actor_id) REFERENCES users(id), FOREIGN KEY(review_id) REFERENCES product_reviews(id),
    FOREIGN KEY(banner_id) REFERENCES banners(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS report_access (
    id CHAR(36) PRIMARY KEY, actor_id CHAR(36) NOT NULL, report_kind VARCHAR(20) NOT NULL,
    provider VARCHAR(20) NOT NULL, range_from DATETIME(6) NOT NULL, range_to DATETIME(6) NOT NULL,
    output_format VARCHAR(8) NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`
];
export const merchandisingCleanup=['report_access','merchandising_audit','banners','product_reviews'];
