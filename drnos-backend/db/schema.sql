-- Dr No Comics database schema.
-- Safe to run more than once (IF NOT EXISTS everywhere).
-- Run with: npm run db:setup

CREATE TABLE IF NOT EXISTS customer (
  cus_id        SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff (
  staff_id      SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog (
  catalog_id      SERIAL PRIMARY KEY,
  staff_id        INT REFERENCES staff(staff_id),
  sku             VARCHAR(30) NOT NULL UNIQUE,
  title           VARCHAR(300) NOT NULL,
  issue_number    NUMERIC,
  author          VARCHAR(200),
  artist          VARCHAR(200),
  publisher       VARCHAR(150),
  category        VARCHAR(50) NOT NULL DEFAULT 'Uncategorized',
  description     TEXT,
  price           NUMERIC(8,2),          -- NULL = price on request
  cover_image_url TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_catalog_title     ON catalog (LOWER(title));
CREATE INDEX IF NOT EXISTS idx_catalog_author    ON catalog (LOWER(author));
CREATE INDEX IF NOT EXISTS idx_catalog_publisher ON catalog (publisher);
CREATE INDEX IF NOT EXISTS idx_catalog_category  ON catalog (category);

CREATE TABLE IF NOT EXISTS orders (
  order_id     SERIAL PRIMARY KEY,
  cus_id       INT NOT NULL REFERENCES customer(cus_id),
  order_date   TIMESTAMP NOT NULL DEFAULT NOW(),
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','contacted','completed')),
  receipt_sent BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS order_item (
  order_item_id SERIAL PRIMARY KEY,
  order_id      INT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  catalog_id    INT NOT NULL REFERENCES catalog(catalog_id),
  quantity      INT NOT NULL CHECK (quantity > 0),
  unit_price    NUMERIC(8,2)             -- price at order time, NULL if price on request
);
