import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import worker from '../worker/index.mjs';
import { testRuntime } from './test-runtime.mjs';

test('Home hero uses two product slides without a video', async () => {
  const env=await testRuntime();
  const fetch=path=>worker.fetch(new Request('https://afit.example.test'+path),env);
  const home=await (await fetch('/')).text();
  assert.doesNotMatch(home,/id="hero-video"/);
  assert.match(home,/data-hero-index="0"/);
  assert.match(home,/data-hero-index="1"/);
  for (const index of [1,2]) {
    assert.match(home,new RegExp('/assets/hero-products-'+index+'\\.jpg'));
    assert.equal((await fetch('/assets/hero-products-'+index+'.jpg')).status,200);
  }
});

test('owner operations, live storefront, server pricing, idempotency and transactional inventory', async () => {
  const env=await testRuntime();
  const origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const post=(path,body,headers={})=>fetch(path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
  const manage=(path,body)=>post('/api/admin/'+path,body,owner);
  const adminGet=path=>fetch('/api/admin/'+path,{headers:owner});
  assert.equal((await adminGet('data')).status,200);
  assert.equal((await fetch('/api/admin/data')).status,403);
  assert.equal((await fetch('/api/admin/orders',{headers:{...owner,'oai-authenticated-user-email':'other@example.test'}})).status,403);
  assert.equal((await manage('stock',{variant:'fake',delta:-1})).status,409);
  assert.equal((await post('/api/admin/stock',{variant:'fake',delta:1},{...owner,origin:'https://other.example.test'})).status,403);
  const signInPage = await fetch('/admin/');
  assert.match(await signInPage.text(),/Continuer avec ChatGPT/);
  assert.match(signInPage.headers.get('content-security-policy'),/frame-ancestors 'self' https:\/\/chatgpt\.com$/);
  const dashboard = await fetch('/admin/',{headers:owner});
  assert.match(await dashboard.text(),/admin-main/);
  assert.match(dashboard.headers.get('content-security-policy'),/frame-ancestors 'none'$/);
  assert.equal(dashboard.headers.get('x-frame-options'),'DENY');
  const homepage = await fetch('/');
  assert.match(await homepage.text(),/34 produits/);
  assert.match(homepage.headers.get('content-security-policy'),/frame-ancestors 'self' https:\/\/chatgpt\.com$/);
  assert.equal(homepage.headers.get('x-frame-options'),null);
  assert.match(await (await fetch('/boutique/')).text(),/Whey Concentrate Lazar Angelov/);
  assert.match(await (await fetch('/categories/proteines/')).text(),/IsoWhey Lazar Angelov/);
  assert.equal((await fetch('/assets/afit-hero.mp4',{headers:{range:'bytes=0-99'}})).status,206);

  const png=await readFile(new URL('../public/assets/icon.png',import.meta.url));
  const photo=await fetch('/api/admin/image',{method:'POST',headers:{...owner,origin,'content-type':'image/png'},body:png});
  assert.equal(photo.status,201);
  const {url:image}=await photo.json();
  assert.equal((await fetch(image)).headers.get('content-type'),'image/png');

  const category=await manage('categories',{name:'Test local',short:'Essai local',text:'Fixture de test',sort:12,color:'#123456'});
  assert.equal(category.status,200);
  const fields={name:'Barre test',brand:'AFIT',group:'test-local',type:'Barre',size:'1 unité',description:'Fiche locale <test>',price:4900,image,active:true,featured:true,variants:[{label:'Chocolat'}]};
  const added=await manage('products',fields);
  assert.equal(added.status,200,await added.clone().text());
  const {id}=await added.json();
  assert.match(await (await fetch('/')).text(),/Barre test/);
  const product=await (await adminGet('data')).json().then(x=>x.products.find(p=>p.id===id));
  const [{id:variant}]=product.variants;
  const page='/produits/'+id+'/';
  assert.match(await (await fetch(page)).text(),/Fiche locale &lt;test&gt;/);
  assert.match(await (await fetch(page)).text(),/Rupture de stock/);
  assert.equal((await manage('stock',{variant,delta:3,reference:'Test stock'})).status,200);
  const availablePage=await (await fetch(page)).text();
  assert.match(availablePage,/En stock/);
  assert.match(availablePage,/Commander maintenant/);
  assert.match(availablePage,/id="direct-order-dialog"/);
  assert.doesNotMatch(availablePage,/Ajouter au panier/);

  const payload={name:'Client local',phone:'0600000000',city:'Marrakech',address:'Adresse de test',note:'Note de test',items:[{variant,quantity:2}],total:9800,idempotency:'test-order-1234'};
  assert.equal((await post('/api/orders',{...payload,total:1})).status,409);
  const response=await post('/api/orders',payload);
  assert.equal(response.status,201,await response.clone().text());
  const order=await response.json();
  assert.equal(order.total,98);
  const stored=(await (await adminGet('orders')).json()).orders.find(o=>o.id===order.id);
  assert.deepEqual([stored.name,stored.phone,stored.city,stored.address,stored.note],['Client local','+212600000000','Marrakech','Adresse de test','Note de test']);
  assert.deepEqual(stored.items[0],{variant,quantity:2,product:id,name:'Barre test',brand:'AFIT',size:'1 unité',label:'Chocolat',price:4900});
  assert.equal(stored.total,9800);
  assert.equal((await fetch('/api/admin/orders')).status,403);
  assert.deepEqual(await (await post('/api/orders',payload)).json(),order);
  assert.equal((await post('/api/orders',{...payload,idempotency:'second-order-1234'})).status,409);

  assert.equal((await manage('order-status',{id:order.id,previous:'pending',status:'delivered'})).status,409);
  assert.equal((await manage('order-status',{id:order.id,previous:'pending',status:'cancelled'})).status,200);
  assert.equal((await manage('order-status',{id:order.id,previous:'pending',status:'cancelled'})).status,409);
  const results=await Promise.all([post('/api/orders',{...payload,idempotency:'race-order-1111'}),post('/api/orders',{...payload,idempotency:'race-order-2222'})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  const stock=(await (await adminGet('data')).json()).products.find(p=>p.id===id).variants[0].stock;
  assert.equal(stock,1);

  assert.equal((await manage('products',{...fields,id,revision:product.revision,active:false,variants:[{id:variant,label:'Chocolat noir'}]})).status,200);
  assert.equal((await fetch(page)).status,404);
  assert.equal((await manage('products',{...fields,id,revision:product.revision,variants:[{id:variant,label:'Chocolat'}]})).status,409);
  const orders=await (await adminGet('orders')).json();
  assert.equal(orders.orders.length,2);
  assert.equal((await fetch('/api/orders')).status,404);
});

test('Replacement catalog uses supplied photos and initializes provisional prices and stock once', async () => {
  const env=await testRuntime();
  const origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const getAdmin=async()=>await (await fetch('/api/admin/data',{headers:owner})).json();
  const products=(await getAdmin()).products;
  assert.equal(products.length,34);
  assert.ok(products.every(p=>p.price>0 && p.inStock && p.variants.every(v=>v.stock===10) && p.description && /^\/assets\/new-catalog\/\d{2}(?:-shaker-unwrapped)?\.webp$/.test(p.image)));
  assert.ok(!products.some(p=>p.id==='nitro-tech-whey-gold'));
  for (const [id, labels] of [
    ['nouveau-hit-eaa-dy',['Cola','Bubblegum']],
    ['nouveau-amino-fuel-applied',['Fruit Burst','Fruit Salad']],
    ['nouveau-mass-gainer-applied',['Strawberry Milkshake','White Chocolate Pistachio']],
    ['nouveau-isowhey-lazar',['Marzipan','Mango Yogurt','Milk Chocolate','Salty Caramel']]
  ]) {
    const p=products.find(item=>item.id===id);
    assert.deepEqual(p.variants.map(v=>v.label),labels);
    const detail=await (await fetch('/produits/'+id+'/')).text();
    assert.match(detail,/Choisir une saveur/);
    assert.match(detail,/Commander maintenant/);
    assert.match(detail,/En stock/);
    for (const label of labels) assert.ok(detail.includes(label),label);
    assert.equal(new Set(p.variants.map(v=>v.image)).size,labels.length);
    for (const v of p.variants) {
      assert.notEqual(v.image,p.image);
      assert.match(v.image,/\.webp$/);
      assert.ok(detail.includes(v.image));
      assert.equal((await fetch(v.image)).status,200);
    }
  }
  for (const product of products) {
    const photo=await fetch(product.image);
    assert.equal(photo.status,200);
    assert.equal(photo.headers.get('content-type'),'image/webp');
    assert.equal((await fetch('/produits/'+product.id+'/')).status,200);
  }
  assert.match(products.find(p=>p.id==='nouveau-shaker-shake-it-now').image,/05-shaker-unwrapped\.webp$/);
  const product=products[0];
  const response=await fetch('/api/admin/products',{method:'POST',headers:{...owner,origin,'content-type':'application/json'},body:JSON.stringify({...product,price:12500})});
  assert.equal(response.status,200);
  assert.equal((await getAdmin()).products.find(p=>p.id===product.id).price,125);
  const variant=product.variants[0].id;
  const stockResponse=await fetch('/api/admin/stock',{method:'POST',headers:{...owner,origin,'content-type':'application/json'},body:JSON.stringify({variant,delta:-10,reference:'Inventaire réel'})});
  assert.equal(stockResponse.status,200);
  assert.equal((await getAdmin()).products.find(p=>p.id===product.id).variants[0].stock,0);
});


test('Photo migration upgrades only supplied catalog photos and preserves owner changes', async () => {
  const env=await testRuntime();
  const { catalogData, run }=await import('../worker/data.mjs');
  await catalogData(env.DB);
  await run(env.DB,"DELETE FROM settings WHERE key='clean-catalog-photos-v1'");
  const amino='nouveau-amino-fuel-applied';
  await run(env.DB,'UPDATE products SET image=?,price=65900,price_pending=0 WHERE id=?','/assets/new-catalog/27.jpg',amino);
  await run(env.DB,'DELETE FROM inventory WHERE variant IN (?,?)',amino+'-v1',amino+'-v2');
  await run(env.DB,'UPDATE variants SET stock=0 WHERE product=?',amino);
  await run(env.DB,'DELETE FROM variants WHERE id=?',amino+'-v2');
  await run(env.DB,'UPDATE variants SET label=?,image=? WHERE id=?','','/assets/new-catalog/27.jpg',amino+'-v1');
  const custom='nouveau-shaker-shake-it-now';
  await run(env.DB,'UPDATE products SET image=?,price=8500,price_pending=0 WHERE id=?','/media/custom.webp',custom);
  const {products}=await catalogData(env.DB);
  const migrated=products.find(p=>p.id===amino);
  assert.equal(migrated.price,659);
  assert.equal(migrated.image,'/assets/new-catalog/27.webp');
  assert.deepEqual(migrated.variants.map(v=>[v.label,v.stock]),[['Fruit Burst',0],['Fruit Salad',0]]);
  assert.equal(products.find(p=>p.id===custom).image,'/media/custom.webp');
  assert.equal(products.find(p=>p.id===custom).price,85);
  assert.equal((await catalogData(env.DB)).products.find(p=>p.id===amino).revision,migrated.revision);
});

test('Individual flavour selection preserves exact order name and inventory', async () => {
  const env=await testRuntime();
  const origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const getAdmin=async()=>await (await fetch('/api/admin/data',{headers:owner})).json();
  const p=(await getAdmin()).products.find(p=>p.id==='nouveau-isowhey-lazar');
  const choice=p.variants.find(v=>v.label==='Mango Yogurt');
  assert.match(choice.image,/32-mango-yogurt\.webp$/);
  const res=await fetch('/api/orders',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Client local',phone:'0600000000',city:'Marrakech',address:'Adresse test locale',items:[{variant:choice.id,quantity:1}],total:p.price*100,idempotency:'flavor-test-order'})});
  assert.equal(res.status,201,await res.clone().text());
  const {id}=await res.json();
  const order=(await (await fetch('/api/admin/orders',{headers:owner})).json()).orders.find(o=>o.id===id);
  assert.equal(order.items[0].name,p.name);
  assert.equal(order.items[0].label,'Mango Yogurt');
  assert.equal(order.items[0].variant,choice.id);
  const after=(await getAdmin()).products.find(v=>v.id===p.id);
  assert.equal(after.variants.find(v=>v.id===choice.id).stock,9);
  assert.ok(after.variants.filter(v=>v.id!==choice.id).every(v=>v.stock===10));
});

test('Shaker color variants keep independent stock and exact order color', async () => {
  const env=await testRuntime();
  const origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const getAdmin=async()=>await (await fetch('/api/admin/data',{headers:owner})).json();
  const id='nouveau-shaker-shake-it-now';
  const p=(await getAdmin()).products.find(p=>p.id===id);
  assert.deepEqual(p.variants.map(v=>[v.label,v.stock]),[['Noir',10],['Blanc',10]]);
  assert.equal(p.variants[0].id,id+'-v1');
  const white=p.variants[1];
  assert.match(white.image,/05-shaker-white\.webp$/);
  assert.equal((await fetch(white.image)).status,200);
  const page=await (await fetch('/produits/'+id+'/')).text();
  assert.match(page,/Choisir une couleur/);
  assert.ok(page.includes(white.image));
  const res=await fetch('/api/orders',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Client local',phone:'0600000000',city:'Marrakech',address:'Adresse test locale',items:[{variant:white.id,quantity:1}],total:p.price*100,idempotency:'shaker-white-order'})});
  assert.equal(res.status,201,await res.clone().text());
  const {id:orderId}=await res.json();
  const order=(await (await fetch('/api/admin/orders',{headers:owner})).json()).orders.find(o=>o.id===orderId);
  assert.equal(order.items[0].label,'Blanc');
  const after=(await getAdmin()).products.find(v=>v.id===id);
  assert.deepEqual(after.variants.map(v=>[v.label,v.stock]),[['Noir',10],['Blanc',9]]);
});

test('Unique serials persist and print sheets are owner-only, selectable and QR accessible', async () => {
  const env=await testRuntime();
  const origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const {products}=await (await fetch('/api/admin/data',{headers:owner})).json();
  const p=products.find(p=>p.id==='nouveau-shaker-shake-it-now');
  const makeOrder=(n,variant)=>fetch('/api/orders',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Client test '+n,phone:'0600000000',city:'Marrakech',address:'Adresse <test> '+n,note:'Note '+n,items:[{variant,quantity:1}],total:p.price*100,idempotency:'print-test-'+n})});
  const responses=await Promise.all([makeOrder(1,p.variants[0].id),makeOrder(2,p.variants[1].id)]);
  assert.deepEqual(responses.map(r=>r.status),[201,201]);
  const [a,b]=await Promise.all(responses.map(r=>r.json()));
  const list=(await (await fetch('/api/admin/orders',{headers:owner})).json()).orders;
  assert.deepEqual(list.map(o=>o.serial).sort(),['AF-000001','AF-000002']);
  const first=list.find(o=>o.id===a.id);
  const search=await (await fetch('/api/admin/orders?q='+first.serial,{headers:owner})).json();
  assert.equal(search.orders.length,1);
  assert.equal(search.orders[0].id,a.id);
  const url='/admin/print/?ids='+encodeURIComponent(a.id+','+b.id);
  const denied=await fetch(url);
  assert.equal(denied.status,403);
  assert.doesNotMatch(await denied.text(),/Client test/);
  const print=await fetch(url,{headers:owner});
  assert.equal(print.status,200);
  assert.match(print.headers.get('cache-control'),/no-store/);
  assert.match(print.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  const html=await print.text();
  assert.equal((html.match(/class="shipping-label"/g)||[]).length,2);
  assert.equal((html.match(/class="qr-code"/g)||[]).length,2);
  assert.match(html,/100 × 150 mm/);
  assert.match(html,/afit-logo\.webp/);
  assert.match(html,/\.print-brand\{background:#fff/);
  assert.match(html,/filter:brightness\(0\)/);
  assert.doesNotMatch(html,/Shaker Shake It Now/);
  const a4=await (await fetch(url+'&format=a4',{headers:owner})).text();
  assert.equal((a4.match(/class="order-sheet"/g)||[]).length,2);
  assert.match(a4,/Shake It Now — Noir/);
  assert.match(a4,/Shake It Now — Blanc/);
  const deep='/admin/?order='+a.id;
  const gate=await (await fetch(deep)).text();
  assert.ok(gate.includes(encodeURIComponent(deep)));
  const protectedRoute='/api/admin/order?id='+a.id;
  assert.equal((await fetch(protectedRoute)).status,403);
  assert.equal((await (await fetch(protectedRoute,{headers:owner})).json()).order.serial,first.serial);
  assert.match(html,/Adresse &lt;test&gt; 1/);
  assert.match(html,/Client test 2/);
  assert.match(html,/Imprimer \/ PDF/);
  assert.equal((await fetch('/admin/print/?ids=AF-NOTFOUND',{headers:owner})).status,404);
  const single=await (await fetch('/admin/print/?ids='+a.id,{headers:owner})).text();
  assert.equal((single.match(/class="shipping-label"/g)||[]).length,1);
  assert.doesNotMatch(single,/Client test 2/);
  const {run}=await import('../worker/data.mjs');
  await run(env.DB,"DELETE FROM settings WHERE key='order-serials-backfill-v1'");
  await run(env.DB,'DELETE FROM order_serials WHERE order_id=?',a.id);
  const backfilled=(await (await fetch('/api/admin/orders',{headers:owner})).json()).orders;
  assert.equal(backfilled.length,2);
  assert.equal(new Set(backfilled.map(o=>o.serial)).size,2);
  assert.equal(backfilled.find(o=>o.id===b.id).serial,list.find(o=>o.id===b.id).serial);
});


test('Gift choice is validated and stored with the customer order', async () => {
  const env=await testRuntime(), origin='https://afit.example.test';
  const owner={'oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.ADMIN_OWNER_EMAIL};
  const fetch=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
  const {products}=await (await fetch('/api/admin/data',{headers:owner})).json();
  const product=products.find(p=>p.id==='nouveau-whey-lazar');
  const gift=products.find(p=>p.id==='nouveau-shaker-shake-it-now');
  const payload={name:'Client local',phone:'0600000000',city:'Marrakech',address:'Adresse test locale',note:'Appartement 2',gift:gift.variants[0].id,items:[{variant:product.variants[0].id,quantity:1}],total:product.price*100,idempotency:'promo-gift-order'};
  const post=body=>fetch('/api/orders',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const result=await post(payload);
  assert.equal(result.status,201,await result.clone().text());
  const order=await result.json();
  const saved=(await (await fetch('/api/admin/orders',{headers:owner})).json()).orders.find(o=>o.id===order.id);
  assert.match(saved.note,/Accessoire offert demandé : Shaker Shake It Now — Noir/);
  assert.match(saved.note,/Appartement 2/);
  assert.equal((await post({...payload,idempotency:'invalid-gift-order',gift:'fake'})).status,409);
});

test('Free shipping price increase applies once and keeps later admin changes', async () => {
  const env=await testRuntime();
  const {catalogData,run}=await import('../worker/data.mjs');
  const data=await catalogData(env.DB,true);
  assert.equal(data.settings.shipping,0);
  assert.equal(data.settings.freeShipping,0);
  const p=data.products.find(p=>p.id==='nouveau-shaker-shake-it-now');
  assert.equal(p.price,94);
  await run(env.DB,'UPDATE products SET price=9900 WHERE id=?',p.id);
  assert.equal((await catalogData(env.DB,true)).products.find(x=>x.id===p.id).price,99);
});
