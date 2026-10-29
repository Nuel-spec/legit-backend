import {supportCleanup} from '../support/schema.js';
import {merchandisingCleanup} from '../merchandising/schema.js';
import {paymentCleanup} from '../payments/schema.js';
import {fulfilmentCleanup} from '../fulfilment/schema.js';
import {earningsCleanup} from '../earnings/schema.js';
export const orderTables = [
  `CREATE TABLE IF NOT EXISTS orders (
    id CHAR(36) PRIMARY KEY, basket_id CHAR(36) NOT NULL, quote_id CHAR(36) NOT NULL UNIQUE,
    user_id CHAR(36) NULL, guest_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    status ENUM('pending_payment','cancelled','failed','expired') NOT NULL DEFAULT 'pending_payment',
    version INT UNSIGNED NOT NULL DEFAULT 1, snapshot MEDIUMTEXT NOT NULL,
    expires_at DATETIME(6) NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(basket_id) REFERENCES baskets(id), FOREIGN KEY(quote_id) REFERENCES checkout_quotes(id),
    FOREIGN KEY(user_id) REFERENCES users(id), INDEX(status,expires_at,id),
    CHECK((user_id IS NULL AND guest_token_hash IS NOT NULL) OR (user_id IS NOT NULL AND guest_token_hash IS NULL))
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS order_suborders (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL, seller_id CHAR(36) NULL,
    portion_key VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    snapshot MEDIUMTEXT NOT NULL, UNIQUE(order_id,portion_key),
    FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(seller_id) REFERENCES sellers(id)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS order_lines (
    order_id CHAR(36) NOT NULL, suborder_id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL, unit_price_minor BIGINT UNSIGNED NOT NULL,
    line_total_minor BIGINT UNSIGNED NOT NULL, PRIMARY KEY(order_id,product_id),
    FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(suborder_id) REFERENCES order_suborders(id),
    FOREIGN KEY(product_id) REFERENCES products(id), CHECK(quantity BETWEEN 1 AND 99),
    CHECK(unit_price_minor BETWEEN 1 AND 1000000000000), CHECK(line_total_minor<=9007199254740991)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS inventory_reservations (
    order_id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL, quantity SMALLINT UNSIGNED NOT NULL,
    state ENUM('active','released') NOT NULL DEFAULT 'active', released_at DATETIME(6) NULL,
    PRIMARY KEY(order_id,product_id), INDEX(product_id,state), FOREIGN KEY(order_id) REFERENCES orders(id),
    FOREIGN KEY(product_id) REFERENCES products(id), CHECK(quantity BETWEEN 1 AND 99)
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id CHAR(36) PRIMARY KEY, order_id CHAR(36) NOT NULL, event_code VARCHAR(32) NOT NULL,
    actor_id CHAR(36) NULL, order_version INT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE(order_id,order_version), FOREIGN KEY(order_id) REFERENCES orders(id), FOREIGN KEY(actor_id) REFERENCES users(id)
  ) ENGINE=InnoDB`
];
export const orderCleanup = [...supportCleanup,...merchandisingCleanup,...earningsCleanup,...fulfilmentCleanup,...paymentCleanup,'order_events','inventory_reservations','order_lines','order_suborders','orders'];
