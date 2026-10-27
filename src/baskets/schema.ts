import { orderCleanup } from '../orders/schema.js';
export const basketTables = [
  `CREATE TABLE IF NOT EXISTS baskets (
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NULL UNIQUE,
    guest_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY(user_id) REFERENCES users(id),
    CHECK ((user_id IS NOT NULL AND guest_token_hash IS NULL) OR
           (user_id IS NULL AND guest_token_hash IS NOT NULL))
  ) ENGINE=InnoDB`
];

// Only used by guarded disposable-schema test/fixture cleanup.
export const basketCleanup = [...orderCleanup, 'basket_operations', 'checkout_quotes', 'basket_merges', 'basket_items', 'baskets', 'checkout_audit', 'delivery_options', 'checkout_settings'];
