import { all, one, run, stmt, catalogData, defaults, ensureSeed } from './data.mjs';

export const json = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };
const trim = (value, max, label, min = 0) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) fail(`${label} est invalide.`);
  return text;
};
const integer = (value, min, max, label) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail(`${label} est invalide.`);
  return value;
};
const slugify = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 85).replace(/-$/,'');
const localImage = (value, optional = false) => {
  if (optional && !value) return '';
  if (typeof value !== 'string' || !/^\/(?:assets\/products\/[a-z0-9-]+\.webp|assets\/new-catalog\/\d{2}(?:-v\d+)?\.(?:jpg|webp)|media\/[a-z0-9-]+\.(?:png|jpg|webp))$/.test(value)) fail('Ajoute une image du catalogue ou téléverse une photo.');
  return value;
};
const requestSize = (request, max) => {
  if (Number(request.headers.get('content-length')) > max) fail('Fichier ou formulaire trop volumineux.', 413);
};
async function readBody(request, max) {
  requestSize(request, max);
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); fail('Fichier ou formulaire trop volumineux.', 413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
async function readJSON(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) fail('Format de formulaire invalide.', 415);
  const bytes = await readBody(request, 100_000);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { fail('Le formulaire est invalide.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Le formulaire est invalide.');
  return body;
}

export function owner(request, env) {
  const id = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return Boolean(id && email && env.ADMIN_OWNER_EMAIL && email === env.ADMIN_OWNER_EMAIL.trim().toLowerCase());
}

function guardOrigin(request, url) {
  if (request.headers.get('origin') !== url.origin) fail('Origine de la demande refusée.', 403);
}

async function placeOrder(db, input) {
  await ensureSeed(db);
  const idem = trim(input.idempotency, 60, 'Référence', 12);
  if (!/^[a-z0-9-]+$/i.test(idem)) fail('Référence invalide.');
  const name = trim(input.name, 90, 'Nom', 2);
  let phone = trim(input.phone, 25, 'Téléphone', 8).replace(/[\s().-]/g, '');
  if (/^0[5-7][0-9]{8}$/.test(phone)) phone = '+212' + phone.slice(1);
  if (!/^\+212[5-7][0-9]{8}$/.test(phone)) fail('Entre un numéro de téléphone marocain valide.');
  const city = trim(input.city, 80, 'Ville', 2);
  const address = trim(input.address, 260, 'Adresse', 5);
  const customerNote = trim(input.note, 220, 'Note');
  const gift = trim(input.gift,120,'Accessoire offert');
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 30) fail('Le panier doit contenir 1 à 30 références.');
  const requested = input.items.map(item => ({
    variant: trim(item?.variant, 120, 'Référence produit', 1),
    quantity: integer(item?.quantity, 1, 99, 'Quantité')
  }));
  if (new Set(requested.map(i => i.variant)).size !== requested.length) fail('Actualise le panier puis réessaie.');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(gift?[name,phone,city,address,customerNote,gift,requested]:[name,phone,city,address,customerNote,requested])));
  const fingerprint = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
  const receipt = existing => {
    if (existing.fingerprint !== fingerprint) fail('Cette référence a déjà été utilisée.', 409);
    return { id: existing.id, total: existing.total / 100 };
  };
  const existing = await one(db, 'SELECT id,total,fingerprint FROM orders WHERE idem=?', idem);
  if (existing) return receipt(existing);
  const data = await catalogData(db);
  if (!data.settings.open) fail('La boutique n’accepte pas de commandes pour le moment.', 409);
  const giftMatch=gift && data.products.flatMap(p=>p.variants.map(v=>({p,v}))).find(({p,v})=>p.group==='accessoires'&&v.id===gift&&v.active&&v.stock>0);
  if(gift&&!giftMatch) fail('Cet accessoire offert n’est plus disponible. Choisis-en un autre.',409);
  const note=[giftMatch?'Accessoire offert demandé : '+[giftMatch.p.name,giftMatch.v.label].filter(Boolean).join(' — '):'',customerNote].filter(Boolean).join('\n');
  const variants = new Map(data.products.flatMap(p => p.variants.map(v => [v.id, {p,v}])));
  const items = requested.map(item => {
    const match = variants.get(item.variant);
    if (!match || match.v.stock < item.quantity) fail('Un produit du panier est en rupture ou la quantité n’est plus disponible.', 409);
    const {p,v} = match;
    if (p.price === null) fail('Le prix d’un produit du panier est à venir.', 409);
    return {...item, product:p.id, name:p.name, brand:p.brand, size:p.size, label:v.label, price:Math.round(p.price*100)};
  });
  const subtotal = items.reduce((sum,item) => sum + item.price * item.quantity,0);
  const shipping = data.settings.freeShipping > 0 && subtotal >= data.settings.freeShipping ? 0 : data.settings.shipping;
  const total = subtotal + shipping;
  if (input.total !== total) fail('Le prix ou les frais ont changé. Actualise la page et vérifie le total avant de commander.', 409);
  const id = 'AF-' + crypto.randomUUID().slice(0,8).toUpperCase();
  try {
    await run(db, 'INSERT INTO orders(id,idem,fingerprint,name,phone,city,address,note,items,subtotal,shipping,total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id,idem,fingerprint,name,phone,city,address,note,JSON.stringify(items),subtotal,shipping,total);
  } catch (error) {
    const duplicate = await one(db, 'SELECT id,total,fingerprint FROM orders WHERE idem=?', idem);
    if (duplicate) return receipt(duplicate);
    if (/stock_or_price_changed|shop_closed|shipping_changed/.test(error.message)) fail('Disponibilité ou prix modifié. Actualise le panier et réessaie.',409);
    throw error;
  }
  return {id,total:total/100};
}

async function saveProduct(db, body) {
  const name = trim(body.name, 120, 'Nom', 2);
  const brand = trim(body.brand, 80, 'Marque', 1);
  const group = trim(body.group, 85, 'Catégorie', 1);
  if (!await one(db,'SELECT id FROM categories WHERE id=?',group)) fail('Catégorie inconnue.');
  const type = trim(body.type, 75, 'Type', 1);
  const size = trim(body.size, 45, 'Format');
  const description = trim(body.description, 4000, 'Description');
  const image = localImage(body.image);
  const revision = body.id ? integer(body.revision,1,999999,'Version') : 0;
  let id = body.id || slugify(body.slug || name);
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length>85) fail('Adresse du produit invalide.');
  if (!revision && await one(db,'SELECT id FROM products WHERE id=?',id)) id += '-' + crypto.randomUUID().slice(0,6);
  const current = revision ? await one(db,'SELECT revision,price_pending FROM products WHERE id=?',id) : null;
  if (revision && current?.revision !== revision) fail('Cette fiche a changé. Recharge avant de sauvegarder.',409);
  const pricePending = current?.price_pending === 1 && body.price === null;
  const price = pricePending ? 1 : integer(body.price, 1, 9999999, 'Prix');
  if (!Array.isArray(body.variants) || !body.variants.length || body.variants.length>16) fail('Ajoute 1 à 16 variantes.');
  const old = revision ? await all(db,'SELECT id FROM variants WHERE product=?',id) : [];
  const entries = body.variants.map((v,i) => {
    const variantId = v?.id || crypto.randomUUID();
    if (v?.id && !old.some(x => x.id === v.id)) fail('Variante inconnue.');
    const label = trim(v?.label, 70, 'Libellé de variante', body.variants.length>1 ? 1 : 0);
    return {id:variantId,label,image:localImage(v?.image,true),sort:i};
  });
  if (new Set(entries.map(v => v.id)).size!==entries.length || new Set(entries.map(v => v.label.toLowerCase())).size!==entries.length) fail('Chaque variante doit avoir un libellé unique.');
  const token = crypto.randomUUID();
  const fields = [name,brand,group,type,size,description,price,image,Number(body.featured===true),Number(body.active===true)];
  const writes = [revision
    ? stmt(db,'UPDATE products SET name=?,brand=?,category=?,type=?,size=?,description=?,price=?,image=?,featured=?,active=?,price_pending=?,revision=revision+1,edit_token=? WHERE id=? AND revision=?', ...fields, Number(pricePending),token,id,revision)
    : stmt(db,'INSERT INTO products(id,name,brand,category,type,size,description,price,image,featured,active,sort,edit_token) VALUES (?,?,?,?,?,?,?,?,?,?,?,COALESCE((SELECT MAX(sort)+1 FROM products),0),?)',id,...fields,token)];
  writes.push(stmt(db,'UPDATE variants SET active=0 WHERE product=? AND EXISTS(SELECT 1 FROM products WHERE id=? AND edit_token=?)',id,id,token));
  for (const entry of entries) {
    writes.push(stmt(db,`INSERT INTO variants(id,product,label,image,sort,active) SELECT ?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM products WHERE id=? AND edit_token=?)
      ON CONFLICT(id) DO UPDATE SET label=excluded.label,image=excluded.image,sort=excluded.sort,active=1`,
      entry.id,id,entry.label,entry.image,entry.sort,id,token));
  }
  const result = await db.batch(writes);
  if (!result[0].meta.changes) fail('Cette fiche a changé. Recharge avant de sauvegarder.',409);
  return {id};
}

async function saveCategory(db, body) {
  const name = trim(body.name, 70, 'Nom', 2);
  const id = body.id || slugify(name);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id==='all' || id.length>85) fail('Adresse de catégorie invalide.');
  const fields = [name,trim(body.short,110,'Sous-titre'),trim(body.text,400,'Description'),/^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '#2359f6',integer(body.sort,0,1000,'Ordre')];
  if (body.id) {
    if (!(await run(db,'UPDATE categories SET name=?,short=?,description=?,color=?,sort=? WHERE id=?',...fields,id)).meta.changes) fail('Catégorie inconnue.',404);
  } else {
    if (!(await run(db,'INSERT OR IGNORE INTO categories(id,name,short,description,color,sort) VALUES (?,?,?,?,?,?)',id,...fields)).meta.changes) fail('Cette catégorie existe déjà.',409);
  }
  return {id};
}

async function saveSettings(db, body) {
  const next = { ...defaults };
  for (const [key,label,max] of [['banner','Bandeau',100],['eyebrow','Surtitre',65],['headline','Titre',42],['headlineAccent','Titre bleu',42],['heroText','Introduction',250],['delivery','Livraison',850],['phone','Téléphone',30],['contact','Email',120]]) {
    next[key] = trim(body[key],max,label,['headline','headlineAccent'].includes(key)?1:0);
  }
  if (next.phone && !/^\+?[\d\s().-]{8,26}$/.test(next.phone)) fail('Numéro de contact invalide.');
  if (next.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.contact)) fail('Email de contact invalide.');
  next.open = body.open === true;
  next.shipping = integer(body.shipping,0,100000,'Frais');
  next.freeShipping = integer(body.freeShipping,0,10000000,'Seuil');
  next.lowStock = integer(body.lowStock,0,9999,'Seuil stock');
  await run(db,"UPDATE settings SET value=? WHERE key='store'",JSON.stringify(next));
  return {settings:next};
}

const photoFormats = [
  ['image/jpeg','jpg',[255,216,255]],
  ['image/png','png',[137,80,78,71,13,10,26,10]],
  ['image/webp','webp',[82,73,70,70]]
];
async function uploadPhoto(request, env) {
  if (!env.BUCKET) fail('Le stockage de photos est temporairement indisponible.',503);
  const data = await readBody(request,5_000_000);
  const format = photoFormats.find(([mime,,head]) => request.headers.get('content-type') === mime && head.every((byte,i)=>data[i]===byte));
  if (!format || data.length<60 || (format[1]==='webp' && String.fromCharCode(...data.slice(8,12))!=='WEBP')) fail('Choisis une image JPG, PNG ou WebP valide.');
  const key = crypto.randomUUID() + '.' + format[1];
  await env.BUCKET.put(key,data,{httpMetadata:{contentType:format[0]}});
  return {url:'/media/'+key};
}

export async function api(request,env,url) {
  const admin = url.pathname.startsWith('/api/admin/');
  if (admin && !owner(request,env)) return json({error:'Accès réservé au propriétaire.'},403);
  if (request.method !== 'GET') guardOrigin(request,url);
  const db = env.DB;
  const route = url.pathname;
  if (!admin && request.method==='POST' && route==='/api/orders') return json(await placeOrder(db,await readJSON(request)),201);
  if (!admin) return json({error:'Page introuvable.'},404);

  await ensureSeed(db);
  if (request.method === 'GET') {
    if (route==='/api/admin/data') {
      const data = await catalogData(db,true);
      const stats = await all(db,'SELECT status,COUNT(*) AS count,COALESCE(SUM(total),0) AS value FROM orders GROUP BY status');
      return json({...data,stats});
    }
    if (route==='/api/admin/order') {
      const id=url.searchParams.get('id')||'';
      if(!/^AF-[A-Z0-9-]{1,50}$/i.test(id)) return json({error:'Référence invalide.'},400);
      const order=await one(db,`SELECT o.id,o.created,o.status,o.name,o.phone,o.city,o.address,o.note,o.items,o.subtotal,o.shipping,o.total,
        printf('AF-%06d',s.serial) AS serial FROM orders o JOIN order_serials s ON s.order_id=o.id WHERE o.id=?`,id);
      if(!order) return json({error:'Commande introuvable.'},404);
      return json({order:{...order,items:JSON.parse(order.items)}});
    }
    if (route==='/api/admin/orders') {
      const status = url.searchParams.get('status') || '';
      const offset = Math.max(0,Math.min(100000,Number.parseInt(url.searchParams.get('offset'),10)||0));
      const q=(url.searchParams.get('q')||'').trim().slice(0,100);
      const orders = await all(db,`SELECT o.id,o.created,o.status,o.name,o.phone,o.city,o.address,o.note,o.items,o.subtotal,o.shipping,o.total,
        printf('AF-%06d',s.serial) AS serial FROM orders o JOIN order_serials s ON s.order_id=o.id
        WHERE (?='' OR o.status=?) AND (?='' OR instr(lower(o.id),lower(?))>0 OR instr(lower(printf('AF-%06d',s.serial)),lower(?))>0
          OR instr(lower(o.name),lower(?))>0 OR instr(o.phone,?)>0)
        ORDER BY o.created DESC,s.serial DESC LIMIT 31 OFFSET ?`,status,status,q,q,q,q,q,offset);
      return json({orders:orders.slice(0,30).map(o=>({...o,items:JSON.parse(o.items)})),more:orders.length>30});
    }
    if (route==='/api/admin/inventory') {
      return json({history:await all(db,'SELECT i.*,p.name,v.label FROM inventory i JOIN variants v ON v.id=i.variant JOIN products p ON p.id=v.product ORDER BY i.sequence DESC LIMIT 100')});
    }
  }
  if (request.method === 'POST') {
    if (route==='/api/admin/image') return json(await uploadPhoto(request,env),201);
    const body = await readJSON(request);
    if (route==='/api/admin/products') return json(await saveProduct(db,body));
    if (route==='/api/admin/categories') return json(await saveCategory(db,body));
    if (route==='/api/admin/settings') return json(await saveSettings(db,body));
    if (route==='/api/admin/stock') {
      const id = trim(body.variant,120,'Variante',1);
      const delta = integer(body.delta,-99999,99999,'Ajustement');
      if (!delta) fail('Entre un ajustement différent de zéro.');
      const result = await run(db,`INSERT INTO inventory(variant,delta,reason,reference,balance)
        SELECT id,?,'Ajustement',?,stock+? FROM variants WHERE id=? AND active=1 AND stock+? BETWEEN 0 AND 99999`,
        delta,trim(body.reference,100,'Motif'),delta,id,delta);
      if (!result.meta.changes) fail('Stock insuffisant ou variante indisponible.',409);
      return json({ok:true});
    }
    if (route==='/api/admin/order-status') {
      const id = trim(body.id,30,'Commande',4);
      const status = trim(body.status,30,'Statut',3);
      const previous = trim(body.previous,30,'Statut actuel',3);
      try {
        if (!(await run(db,'UPDATE orders SET status=? WHERE id=? AND status=? AND status<>?',status,id,previous,status)).meta.changes) fail('La commande a déjà été modifiée.',409);
      } catch (error) {
        if (/invalid_status|CHECK constraint/.test(error.message)) fail('Cette transition de statut n’est pas autorisée.',409);
        throw error;
      }
      return json({ok:true});
    }
  }
  return json({error:'Page introuvable.'},404);
}
