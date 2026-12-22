CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value)));
--> statement-breakpoint
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, short TEXT NOT NULL, description TEXT NOT NULL, color TEXT NOT NULL, sort INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, brand TEXT NOT NULL, category TEXT NOT NULL REFERENCES categories(id),
  type TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 9999999),
  image TEXT NOT NULL, featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1, edit_token TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE variants (
  id TEXT PRIMARY KEY, product TEXT NOT NULL REFERENCES products(id), label TEXT NOT NULL, image TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0), active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX variants_product ON variants(product, sort);
--> statement-breakpoint
CREATE TABLE orders (
  id TEXT PRIMARY KEY, idem TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','shipped','delivered','cancelled')),
  name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL CHECK(json_valid(items) AND json_array_length(items) BETWEEN 1 AND 30),
  subtotal INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL,
  CHECK(total=subtotal+shipping AND shipping>=0)
);
--> statement-breakpoint
CREATE INDEX orders_created ON orders(created DESC);
--> statement-breakpoint
CREATE TABLE inventory (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT, variant TEXT NOT NULL REFERENCES variants(id), delta INTEGER NOT NULL,
  reason TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', balance INTEGER NOT NULL,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER check_order BEFORE INSERT ON orders BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM settings WHERE key='store' AND json_extract(value,'$.open')=1)
    THEN RAISE(ABORT, 'shop_closed') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.items) AS row
    LEFT JOIN variants AS v ON v.id = json_extract(row.value,'$.variant')
    LEFT JOIN products AS p ON p.id = v.product
    WHERE v.id IS NULL OR v.active <> 1 OR p.active <> 1 OR v.stock < json_extract(row.value,'$.quantity')
      OR p.price <> json_extract(row.value,'$.price')
  ) THEN RAISE(ABORT, 'stock_or_price_changed') END;
  SELECT CASE WHEN (SELECT count(DISTINCT json_extract(value,'$.variant')) FROM json_each(NEW.items))
    <> json_array_length(NEW.items) THEN RAISE(ABORT,'duplicate_variant') END;
  SELECT CASE WHEN NEW.shipping <> (
    SELECT CASE WHEN json_extract(value,'$.freeShipping') > 0 AND NEW.subtotal >= json_extract(value,'$.freeShipping')
      THEN 0 ELSE json_extract(value,'$.shipping') END FROM settings WHERE key='store'
  ) THEN RAISE(ABORT, 'shipping_changed') END;
END;
--> statement-breakpoint
CREATE TRIGGER reserve_order AFTER INSERT ON orders BEGIN
  INSERT INTO inventory(variant, delta, reason, reference, balance)
  SELECT v.id, -json_extract(row.value,'$.quantity'), 'Commande', NEW.id, v.stock-json_extract(row.value,'$.quantity')
  FROM json_each(NEW.items) AS row JOIN variants AS v ON v.id=json_extract(row.value,'$.variant');
  UPDATE variants SET stock=stock-(SELECT json_extract(value,'$.quantity') FROM json_each(NEW.items) WHERE json_extract(value,'$.variant')=variants.id)
  WHERE id IN (SELECT json_extract(value,'$.variant') FROM json_each(NEW.items));
END;
--> statement-breakpoint
CREATE TRIGGER validate_order_status BEFORE UPDATE OF status ON orders WHEN OLD.status <> NEW.status BEGIN
  SELECT CASE WHEN NOT (
    (OLD.status='pending' AND NEW.status IN ('confirmed','cancelled')) OR
    (OLD.status='confirmed' AND NEW.status IN ('shipped','cancelled')) OR
    (OLD.status='shipped' AND NEW.status IN ('delivered','cancelled'))
  ) THEN RAISE(ABORT, 'invalid_status') END;
END;
--> statement-breakpoint
CREATE TRIGGER restore_order AFTER UPDATE OF status ON orders WHEN NEW.status='cancelled' AND OLD.status <> NEW.status BEGIN
  INSERT INTO inventory(variant, delta, reason, reference, balance)
  SELECT v.id, json_extract(row.value,'$.quantity'), 'Annulation', NEW.id, v.stock+json_extract(row.value,'$.quantity')
  FROM json_each(NEW.items) AS row JOIN variants AS v ON v.id=json_extract(row.value,'$.variant');
  UPDATE variants SET stock=stock+(SELECT json_extract(value,'$.quantity') FROM json_each(NEW.items) WHERE json_extract(value,'$.variant')=variants.id)
  WHERE id IN (SELECT json_extract(value,'$.variant') FROM json_each(NEW.items));
END;
--> statement-breakpoint
CREATE TRIGGER apply_stock_adjustment AFTER INSERT ON inventory WHEN NEW.reason='Ajustement' BEGIN
  UPDATE variants SET stock=NEW.balance WHERE id=NEW.variant;
END;
