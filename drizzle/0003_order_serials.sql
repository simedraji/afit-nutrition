CREATE TABLE order_serials (
  serial INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id)
);
--> statement-breakpoint
CREATE TRIGGER allocate_order_serial AFTER INSERT ON orders BEGIN
  INSERT INTO order_serials(order_id) VALUES (NEW.id);
END;
