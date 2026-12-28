CREATE TABLE IF NOT EXISTS book_orders (
 id TEXT PRIMARY KEY, sku TEXT NOT NULL CHECK(sku IN ('book1','book2','sticker')), qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 5),
 unit_price INTEGER NOT NULL, shipping INTEGER NOT NULL CHECK(shipping=0), amount INTEGER NOT NULL,
 name TEXT NOT NULL, tel TEXT NOT NULL, zip TEXT NOT NULL, address TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('pending','approving','paid','review','cancelled','failed','preparing','shipped')),
 tid TEXT UNIQUE, tracking TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, paid_at INTEGER, policy_revision TEXT NOT NULL, shipping_surcharge INTEGER NOT NULL DEFAULT 0 CHECK(shipping_surcharge BETWEEN 0 AND 20000)
);
CREATE INDEX IF NOT EXISTS book_orders_status_date ON book_orders(status,created_at DESC);
CREATE TABLE IF NOT EXISTS book_order_alerts (
 order_id TEXT PRIMARY KEY REFERENCES book_orders(id), state TEXT NOT NULL CHECK(state IN ('pending','sending','sent','review')),
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS book_page_views (
 day TEXT NOT NULL, surface TEXT NOT NULL CHECK(surface IN ('homepage','shop')),
 views INTEGER NOT NULL DEFAULT 0 CHECK(views>=0), PRIMARY KEY(day,surface)
);

CREATE TABLE IF NOT EXISTS book_order_items (
 order_id TEXT NOT NULL REFERENCES book_orders(id), sku TEXT NOT NULL CHECK(sku IN ('book1','book2','sticker')),
 qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 5), unit_price INTEGER NOT NULL CHECK(unit_price>0),
 gift_qty INTEGER NOT NULL CHECK(gift_qty BETWEEN 0 AND qty), PRIMARY KEY(order_id,sku)
);
