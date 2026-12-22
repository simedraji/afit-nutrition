import { seed } from './seed.mjs';
import { catalog as replacementCatalog } from './new-catalog.mjs';

export const defaults = {
  open: true, shipping: 3500, freeShipping: 80000, lowStock: 5,
  banner: 'Nutrition sportive · Livraison au Maroc',
  eyebrow: 'Nutrition sportive', headline: 'Repousse', headlineAccent: 'tes limites.',
  heroText: 'Protéines, créatine et compléments de nutrition sportive. Explore les produits par gamme et par marque.',
  delivery: 'Livraison au Maroc. Paiement en espèces à la livraison.',
  phone: '', contact: ''
};

export const stmt = (db, sql, ...args) => db.prepare(sql).bind(...args);
export const all = async (db, sql, ...args) => (await stmt(db, sql, ...args).all()).results;
export const one = (db, sql, ...args) => stmt(db, sql, ...args).first();
export const run = (db, sql, ...args) => stmt(db, sql, ...args).run();
const oldAsset = id => `/assets/products/${id}.webp`;

export async function ensureSeed(db) {
  const state = await one(db, `SELECT
    EXISTS(SELECT 1 FROM settings WHERE key='seed-v1') AS seeded,
    EXISTS(SELECT 1 FROM settings WHERE key='blue-category-colors-v1') AS colors_restored,
    EXISTS(SELECT 1 FROM settings WHERE key='livepro-ankle-strap-v1') AS livepro_added,
    EXISTS(SELECT 1 FROM settings WHERE key='livepro-ankle-strap-price-v1') AS livepro_price_set,
    EXISTS(SELECT 1 FROM settings WHERE key='hand-grip-tf3301-v1') AS hand_grip_added,
    EXISTS(SELECT 1 FROM settings WHERE key='king-of-kings-supports-v1') AS supports_added,
    EXISTS(SELECT 1 FROM settings WHERE key='replacement-catalog-v1') AS catalog_replaced,
    EXISTS(SELECT 1 FROM settings WHERE key='clean-catalog-photos-v1') AS photos_cleaned,
    EXISTS(SELECT 1 FROM settings WHERE key='provisional-catalog-prices-v1') AS priced,
    EXISTS(SELECT 1 FROM settings WHERE key='individual-flavor-photos-v1') AS individual_photos,
    EXISTS(SELECT 1 FROM settings WHERE key='shaker-color-variants-v1') AS shaker_colors,
    EXISTS(SELECT 1 FROM settings WHERE key='order-serials-backfill-v1') AS serials_ready,
    EXISTS(SELECT 1 FROM settings WHERE key='free-shipping-price-adjustment-v1') AS free_shipping_applied`);
  if (!state.seeded) await seedCatalog(db);
  if (!state.colors_restored) await restoreCategoryColors(db);
  if (!state.livepro_added) await addLiveproStrap(db);
  if (!state.livepro_price_set) await setLiveproStrapPrice(db);
  if (!state.hand_grip_added) await addHandGrip(db);
  if (!state.supports_added) await addKingOfKingsSupports(db);
  if (!state.catalog_replaced) await replaceCatalog(db);
  if (!state.photos_cleaned) await cleanCatalogPhotos(db);
  if (!state.priced) await setProvisionalCatalogPrices(db);
  if (!state.individual_photos) await setIndividualFlavorPhotos(db);
  if (!state.shaker_colors) await addShakerColors(db);
  if (!state.serials_ready) await backfillOrderSerials(db);
  if (!state.free_shipping_applied) await applyFreeShippingPrices(db);
}

// Apply the owner's requested one-time adjustment to currently published, priced products.
async function applyFreeShippingPrices(db) {
  const pending="NOT EXISTS (SELECT 1 FROM settings WHERE key='free-shipping-price-adjustment-v1')";
  await db.batch([
    stmt(db,`UPDATE products SET price=price+2500,revision=revision+1
      WHERE active=1 AND price_pending=0 AND price<=9997499 AND ${pending}`),
    stmt(db,`UPDATE settings SET value=json_set(value,'$.shipping',0,'$.freeShipping',0)
      WHERE key='store' AND ${pending}`),
    stmt(db,"INSERT OR IGNORE INTO settings(key,value) VALUES ('free-shipping-price-adjustment-v1','true')")
  ]);
}

// Existing order references stay unchanged. New serials are permanent and unique.
async function backfillOrderSerials(db) {
  await db.batch([
    stmt(db,`INSERT INTO order_serials(order_id) SELECT o.id FROM orders o
      WHERE NOT EXISTS(SELECT 1 FROM order_serials s WHERE s.order_id=o.id)
      ORDER BY o.created ASC,o.rowid ASC`),
    stmt(db,"INSERT OR IGNORE INTO settings(key,value) VALUES ('order-serials-backfill-v1','true')")
  ]);
}

async function replaceCatalog(db) {
  const featured = new Set(['nouveau-whey-lazar','nouveau-isowhey-lazar','nouveau-creatine-biotech',
    'nouveau-mass-gainer-applied','nouveau-amino-fuel-applied','nouveau-shaker-shake-it-now']);
  const products = replacementCatalog.map((p,i) => [
    p.id,p.name,p.brand,p.group,p.type,p.size,p.description,p.image,i,Number(featured.has(p.id))
  ]);
  const variants = replacementCatalog.flatMap(p => (p.flavors.length ? p.flavors : ['']).map((label,i) => [
    p.id+'-v'+(i+1),p.id,label,p.image,i
  ]));
  const extract = count => Array.from({length:count},(_,i)=>`json_extract(value,'$[${i}]')`).join(',');
  await db.batch([
    // Keep old records for order and inventory history, outside the current catalog.
    stmt(db,`INSERT OR IGNORE INTO settings(key,value)
      SELECT 'replacement-catalog-v1', COALESCE(json_group_array(id),'[]') FROM products`),
    stmt(db,`UPDATE products SET active=0, featured=0, revision=revision+1
      WHERE id IN (SELECT value FROM json_each((SELECT value FROM settings WHERE key='replacement-catalog-v1')))`),
    stmt(db,`INSERT OR IGNORE INTO products(id,name,brand,category,type,size,description,image,sort,featured,price,price_pending)
      SELECT ${extract(10)},1,1 FROM json_each(?)`,JSON.stringify(products)),
    stmt(db,`INSERT OR IGNORE INTO variants(id,product,label,image,sort)
      SELECT ${extract(5)} FROM json_each(?)`,JSON.stringify(variants))
  ]);
}

// Update only the known supplied photos; never replace owner-uploaded images.
// Catalog and variant IDs, prices, stock and historical orders stay intact.
async function cleanCatalogPhotos(db) {
  const marker = 'clean-catalog-photos-v1';
  const pending = "NOT EXISTS (SELECT 1 FROM settings WHERE key='clean-catalog-photos-v1')";
  const photos = replacementCatalog.map(p => [
    p.id, p.image, p.image.replace(/\.jpg$/, '.webp')
  ]);
  const amino = 'nouveau-amino-fuel-applied';
  await db.batch([
    // The original Amino Fuel entry lacked flavor labels. Reuse its existing empty
    // zero-stock variant only when it has not been edited or allocated to an order.
    stmt(db, `UPDATE variants SET label='Fruit Burst'
      WHERE id=? AND product=? AND label='' AND stock=0 AND active=1
      AND NOT EXISTS(SELECT 1 FROM inventory WHERE variant=?)
      AND NOT EXISTS(SELECT 1 FROM variants WHERE product=? AND label<>'')
      AND ${pending}`, amino+'-v1', amino, amino+'-v1',amino),
    stmt(db, `INSERT OR IGNORE INTO variants(id,product,label,image,sort)
      SELECT ?,?,'Fruit Salad','/assets/new-catalog/27.jpg',1
      WHERE EXISTS(SELECT 1 FROM variants WHERE id=? AND label='Fruit Burst')
      AND NOT EXISTS(SELECT 1 FROM variants WHERE product=? AND label='Fruit Salad')
      AND ${pending}`,amino+'-v2',amino,amino+'-v1',amino),
    ...photos.flatMap(([id,oldImage,newImage]) => [
      stmt(db,`UPDATE products SET image=?, revision=revision+1
        WHERE id=? AND image=? AND ${pending}`,newImage,id,oldImage),
      stmt(db,`UPDATE variants SET image=?
        WHERE product=? AND image=? AND ${pending}`,newImage,id,oldImage)
    ]),
    stmt(db,"INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')",marker)
  ]);
}

// One-time provisional prices in MAD for the supplied catalog. Only missing prices
// and untouched zero-stock variants are initialized; later owner edits stay intact.
const provisionalPrices = {
  'coudiere-king-5504':129, 'hand-grip-fafa-tf3301':99, 'protege-barre-fafa':89,
  'genouillere-king-5203':149, 'shaker-shake-it-now':69, 'gants-pakka':119,
  'bande-maintien-fafa-bleue':89, 'bande-poignet-fafa':89, 'ceinture-musculation':229,
  'sangle-cheville-livepro':79, 'vit-c-hiro':159, 'corde-saut-livepro':99,
  'zinc-hiro':149, 'ashwagandha-hiro':189, 'omega-3-hiro':199, 'd3-k2-hiro':189,
  'mega-omega-3-biotech':229, 'vitamin-d3-now':179, 'zinc-picolinate-now':179,
  'c-1000-now':199, 'creatine-biotech':399, 'one-a-day-biotech':189,
  'collagen-complex-dy':299, 'hit-eaa-dy':299, 'zinc-now':219, 'creatine-dy':269,
  'amino-fuel-applied':349, 'creatine-applied':279, 'mass-gainer-applied':799,
  'whey-lazar':619, 'glutamine-dy':249, 'isowhey-lazar':749,
  'creapure-everstrong':429, 'game-changer-mass-dy':449
};
async function setProvisionalCatalogPrices(db) {
  const marker = 'provisional-catalog-prices-v1';
  const pending = "NOT EXISTS (SELECT 1 FROM settings WHERE key='provisional-catalog-prices-v1')";
  const ids = replacementCatalog.map(p => p.id);
  const prices = Object.fromEntries(ids.map(id => [id, provisionalPrices[id.slice(8)] * 100]));
  await db.batch([
    stmt(db, `UPDATE products SET price=(SELECT value FROM json_each(?) WHERE key=products.id),
      price_pending=0, revision=revision+1 WHERE active=1 AND price_pending=1
      AND id IN (SELECT key FROM json_each(?)) AND ${pending}`, JSON.stringify(prices), JSON.stringify(prices)),
    stmt(db, `INSERT INTO inventory(variant,delta,reason,reference,balance)
      SELECT v.id,10,'Ajustement','Stock provisoire de démarrage',10
      FROM variants v JOIN products p ON p.id=v.product
      WHERE v.active=1 AND p.active=1 AND v.stock=0 AND p.id IN (SELECT value FROM json_each(?))
      AND NOT EXISTS(SELECT 1 FROM inventory WHERE variant=v.id) AND ${pending}`, JSON.stringify(ids)),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')",marker)
  ]);
}

// The catalog keeps the complete group photo, while every selectable variant
// has its own actual pack photo. Do not overwrite owner-uploaded variant images.
async function setIndividualFlavorPhotos(db) {
  const marker='individual-flavor-photos-v1';
  const pending="NOT EXISTS (SELECT 1 FROM settings WHERE key='individual-flavor-photos-v1')";
  const rows=[
    ['nouveau-hit-eaa-dy','24','Cola','24-cola'],
    ['nouveau-hit-eaa-dy','24','Bubblegum','24-bubblegum'],
    ['nouveau-amino-fuel-applied','27','Fruit Burst','27-fruit-burst'],
    ['nouveau-amino-fuel-applied','27','Fruit Salad','27-fruit-salad'],
    ['nouveau-mass-gainer-applied','29','Strawberry Milkshake','29-strawberry'],
    ['nouveau-mass-gainer-applied','29','White Chocolate Pistachio','29-pistachio'],
    ['nouveau-isowhey-lazar','32','Marzipan','32-marzipan'],
    ['nouveau-isowhey-lazar','32','Mango Yogurt','32-mango-yogurt'],
    ['nouveau-isowhey-lazar','32','Milk Chocolate','32-milk-chocolate'],
    ['nouveau-isowhey-lazar','32','Salty Caramel','32-salty-caramel']
  ];
  const asset=name=>'/assets/new-catalog/'+name;
  await db.batch([
    ...rows.map(([id,original,label,photo])=>stmt(db,`UPDATE variants SET image=?
      WHERE product=? AND label=? AND image IN ('',?,?) AND ${pending}`,
      asset(photo+'.webp'),id,label,asset(original+'.webp'),asset(original+'.jpg'))),
    stmt(db,`UPDATE products SET image=?,revision=revision+1 WHERE id='nouveau-shaker-shake-it-now'
      AND image IN (?,?) AND ${pending}`,asset('05-shaker-unwrapped.webp'),asset('05.webp'),asset('05.jpg')),
    stmt(db,`UPDATE variants SET image=? WHERE product='nouveau-shaker-shake-it-now'
      AND image IN ('',?,?) AND ${pending}`,asset('05-shaker-unwrapped.webp'),asset('05.webp'),asset('05.jpg')),
    stmt(db,"INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')",marker)
  ]);
}

// Keep the original black SKU and stock history; add a white color SKU once.
async function addShakerColors(db) {
  const id='nouveau-shaker-shake-it-now', black=id+'-v1', white=id+'-white-v1';
  const marker='shaker-color-variants-v1';
  const pending="NOT EXISTS (SELECT 1 FROM settings WHERE key='shaker-color-variants-v1')";
  const image='/assets/new-catalog/05-shaker-white.webp';
  await db.batch([
    stmt(db,`UPDATE variants SET label='Noir' WHERE id=? AND product=? AND label='' AND active=1 AND ${pending}`,
      black,id),
    stmt(db,`INSERT OR IGNORE INTO variants(id,product,label,image,sort,active)
      SELECT ?,?,'Blanc',?,COALESCE((SELECT MAX(sort)+1 FROM variants WHERE product=?),1),1
      WHERE EXISTS(SELECT 1 FROM products WHERE id=? AND active=1)
      AND EXISTS(SELECT 1 FROM variants WHERE id=? AND label='Noir' AND active=1)
      AND NOT EXISTS (SELECT 1 FROM variants WHERE product=? AND lower(label)='blanc')
      AND ${pending}`,white,id,image,id,id,black,id),
    stmt(db,`INSERT INTO inventory(variant,delta,reason,reference,balance)
      SELECT id,10,'Ajustement','Stock provisoire de la couleur blanche',10
      FROM variants WHERE id=? AND stock=0 AND active=1
      AND NOT EXISTS(SELECT 1 FROM inventory WHERE variant=?) AND ${pending}`,white,white),
    stmt(db,`UPDATE products SET revision=revision+1,description=CASE
      WHEN description='Shaker noir avec couvercle, pratique pour mélanger et transporter ses boissons de nutrition sportive.'
      THEN 'Shaker avec couvercle, compartiment inférieur et deux couleurs au choix : noir ou blanc. Pratique pour mélanger et transporter ses boissons de nutrition sportive.'
      ELSE description END WHERE id=? AND ${pending}`,id),
    stmt(db,"INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')",marker)
  ]);
}

async function addLiveproStrap(db) {
  const id = 'livepro-ankle-strap';
  const pending = "NOT EXISTS (SELECT 1 FROM settings WHERE key='livepro-ankle-strap-v1')";
  const description = 'Sangle de cheville LivePro noire et rose pour les exercices à la poulie, comme les extensions et les abductions de la hanche.';
  await db.batch([
    stmt(db, `INSERT OR IGNORE INTO products(id,name,brand,category,type,description,price,image,price_pending,sort)
      SELECT ?,'Sangle de cheville LivePro','LivePro','accessoires','Sangle de cheville',?,1,?,1,
        COALESCE((SELECT MAX(sort)+1 FROM products),0) WHERE ${pending}`, id, description, oldAsset(id)),
    stmt(db, `INSERT OR IGNORE INTO variants(id,product,label,sort)
      SELECT ?,?,'',0 WHERE ${pending} AND EXISTS (SELECT 1 FROM products WHERE id=? AND price_pending=1)`, `${id}-v1`, id, id),
    stmt(db, `UPDATE categories SET
      short=CASE WHEN short='Shakers et entonnoirs' THEN 'Shakers, entonnoirs et sangles' ELSE short END,
      description=CASE WHEN description='Découvre les accessoires pour préparer et transporter tes poudres.'
        THEN 'Découvre les accessoires pour préparer tes compléments et t’entraîner.' ELSE description END
      WHERE id='accessoires' AND ${pending}`),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES ('livepro-ankle-strap-v1','true')")
  ]);
}

async function setLiveproStrapPrice(db) {
  await db.batch([
    stmt(db, `UPDATE products SET price=7500, price_pending=0, revision=revision+1
      WHERE id='livepro-ankle-strap' AND price_pending=1
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key='livepro-ankle-strap-price-v1')`),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES ('livepro-ankle-strap-price-v1','true')")
  ]);
}

async function addHandGrip(db) {
  const id = 'hand-grip-tf3301';
  const marker = 'hand-grip-tf3301-v1';
  const missingMarker = 'NOT EXISTS (SELECT 1 FROM settings WHERE key=?)';
  const image = oldAsset(id);
  const description = 'Pince de musculation à ressort pour travailler la force de préhension. Modèle TF3301.';
  await db.batch([
    stmt(db, `INSERT OR IGNORE INTO products(id,name,brand,category,type,description,price,image,sort)
      SELECT ?,'Hand Grip TF3301','FAFA','accessoires','Pince de musculation',?,11000,?,
        COALESCE((SELECT MIN(sort)-1 FROM products WHERE category='accessoires'),0)
      WHERE ${missingMarker}`, id, description, image, marker),
    stmt(db, `INSERT OR IGNORE INTO variants(id,product,label,sort)
      SELECT ?,?,'',0 WHERE ${missingMarker} AND EXISTS(SELECT 1 FROM products WHERE id=? AND image=?)`,
      `${id}-v1`, id, marker, id, image),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')", marker)
  ]);
}

async function addKingOfKingsSupports(db) {
  const marker = 'king-of-kings-supports-v1';
  const missingMarker = 'NOT EXISTS (SELECT 1 FROM settings WHERE key=?)';
  const supports = [
    {id:'coudiere-king-of-kings-5504', name:'Coudière King of Kings 5504', type:'Coudière',
      description:'Coudière de sport noire avec sangle enveloppante. Référence 5504.'},
    {id:'genouillere-king-of-kings-5203', name:'Genouillère King of Kings 5203', type:'Genouillère',
      description:'Genouillère de sport noire et verte avec sangles. Référence 5203.'}
  ];
  const inserts = supports.flatMap(({id,name,type,description}) => {
    const image = oldAsset(id);
    return [
      stmt(db, `INSERT OR IGNORE INTO products(id,name,brand,category,type,description,price,image,price_pending,sort)
        SELECT ?,?,'King of Kings','accessoires',?,?,1,?,1,
          COALESCE((SELECT MIN(sort)-1 FROM products WHERE category='accessoires'),0)
        WHERE ${missingMarker}`, id, name, type, description, image, marker),
      stmt(db, `INSERT OR IGNORE INTO variants(id,product,label,sort)
        SELECT ?,?,'',0 WHERE ${missingMarker} AND EXISTS(SELECT 1 FROM products WHERE id=? AND image=? AND price_pending=1)`,
        `${id}-v1`, id, marker, id, image)
    ];
  });
  await db.batch([...inserts, stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES (?,'true')", marker)]);
}

async function seedCatalog(db) {
  const groups = Object.entries(seed.categories).map(([id, group], i) => [id, group.name, group.short, group.text, group.color, i]);
  const featured = new Set(['nitro-tech-whey-gold','cbum-itholate','platinum-creatine','mass-tech-extreme','vapor-x5','vitamin-c-nutrend']);
  const products = seed.products.map((p, i) => [p.id, p.name, p.brand, p.group, p.type, p.size, Math.round(p.price * 100), oldAsset(p.images[0]), Number(featured.has(p.id)), i]);
  const variants = seed.products.flatMap(p => (p.flavors.length ? p.flavors : ['']).map((label, i) => [
    `${p.id}-v${i+1}`, p.id, label, oldAsset(p.images[i] || p.images[0]), i
  ]));
  const seededRows = (table, columns, rows) => stmt(db, `INSERT OR IGNORE INTO ${table}(${columns.join(',')})
    SELECT ${columns.map((_, i) => `json_extract(value,'$[${i}]')`).join(',')} FROM json_each(?)`, JSON.stringify(rows));
  await db.batch([
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES ('store',?)", JSON.stringify(defaults)),
    seededRows('categories', ['id','name','short','description','color','sort'], groups),
    seededRows('products', ['id','name','brand','category','type','size','price','image','featured','sort'], products),
    seededRows('variants', ['id','product','label','image','sort'], variants),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES ('seed-v1','true')")
  ]);
}

async function restoreCategoryColors(db) {
  // Reverse the previous brand palette once so future admin color edits persist.
  await db.batch([
    stmt(db, `UPDATE categories
      SET color = CASE lower(color)
        WHEN '#d51b34' THEN '#2359f6'
        WHEN '#be304b' THEN '#684bf3'
        WHEN '#a92b40' THEN '#007982'
        WHEN '#86515a' THEN '#445a71'
        WHEN '#991e34' THEN '#273c89'
      END
      WHERE lower(color) IN ('#d51b34', '#be304b', '#a92b40', '#86515a', '#991e34')
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key='blue-category-colors-v1')`),
    stmt(db, "INSERT OR IGNORE INTO settings(key,value) VALUES ('blue-category-colors-v1','true')")
  ]);
}

export async function catalogData(db, admin = false) {
  await ensureSeed(db);
  const archive = await one(db,"SELECT value FROM settings WHERE key='replacement-catalog-v1'");
  const archivedIds = new Set(JSON.parse(archive?.value || '[]'));
  const [categories, products, variants, setting] = await Promise.all([
    all(db, 'SELECT * FROM categories ORDER BY sort, name'),
    all(db, `SELECT * FROM products ${admin ? '' : 'WHERE active=1'} ORDER BY sort, name`),
    all(db, `SELECT v.* FROM variants v JOIN products p ON p.id=v.product ${admin ? '' : 'WHERE v.active=1 AND p.active=1'} ORDER BY v.sort, v.id`),
    one(db, "SELECT value FROM settings WHERE key='store'")
  ]);
  const byProduct = new Map();
  for (const variant of variants) {
    if (!byProduct.has(variant.product)) byProduct.set(variant.product, []);
    byProduct.get(variant.product).push({
      id: variant.id, label: variant.label, image: variant.image,
      stock: admin ? variant.stock : Math.min(99, variant.stock), active: Boolean(variant.active)
    });
  }
  return {
    groups: Object.fromEntries(categories.filter(c => admin || products.some(p => p.category === c.id && !archivedIds.has(p.id))).map(c => [c.id, { name: c.name, short: c.short, text: c.description, color: c.color, sort: c.sort }])),
    products: products.filter(p => !archivedIds.has(p.id)).map(p => {
      const variants = byProduct.get(p.id) || [];
      return { id: p.id, name: p.name, brand: p.brand, group: p.category, type: p.type, size: p.size, description: p.description,
        price: p.price_pending ? null : p.price / 100, image: p.image, featured: Boolean(p.featured), active: Boolean(p.active), revision: p.revision,
        variants, flavors: variants.filter(v => v.label).map(v => v.label), images: variants.map(v => v.image || p.image),
        inStock: variants.some(v => v.active && v.stock > 0) };
    }),
    settings: { ...defaults, ...JSON.parse(setting.value) }
  };
}
