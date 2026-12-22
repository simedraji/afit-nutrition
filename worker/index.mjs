import { api, json, owner } from './api.mjs';
import { catalogData, ensureSeed, all, one } from './data.mjs';
import { printOrders } from './order-print.mjs';
import { storefront } from './storefront.mjs';
import { adminPage } from './admin-page.mjs';

const oldPaths = new Map([
  ['mass-gainer','gainers'],['whey-protein','proteines'],['whey-isolate','proteines'],
  ['clear-whey','proteines'],['vegan-protein','proteines'],['casein','proteines']
]);
const responseHeaders = {
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin'
};
const contentPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
function html(body, status = 200, { privatePage = false } = {}) {
  const ancestors = privatePage ? "'none'" : "'self' https://chatgpt.com";
  const headers = {
    ...responseHeaders,
    'Content-Type':'text/html;charset=UTF-8',
    'Content-Security-Policy':`${contentPolicy}; frame-ancestors ${ancestors}`
  };
  if (privatePage) headers['X-Frame-Options'] = 'DENY';
  return new Response(body, { status, headers });
}
const errorPage = (title,detail) => `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | AFIT</title><link rel="stylesheet" href="/style.css"><main class="shell info-page"><h1>${title}</h1><p>${detail}</p><p><a class="button primary" href="/">Revenir à l’accueil</a></p></main></html>`;

async function route(request,env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path.startsWith('/api/')) return api(request,env,url);
  if (!['GET','HEAD'].includes(request.method)) return new Response('Méthode non autorisée.',{status:405});
  if (path === '/admin') return Response.redirect(new URL('/admin/',url),302);
  if (path === '/admin/') {
    const access=owner(request,env)?'owner':request.headers.has('oai-authenticated-user-id')?'denied':'login';
    const order=url.searchParams.get('order');
    const returnTo=order && /^AF-[A-Z0-9-]{1,50}$/i.test(order) ? '/admin/?'+new URLSearchParams({order}) : '/admin/';
    return html(adminPage(access,returnTo), access === 'denied' ? 403 : 200, { privatePage: access !== 'login' });
  }
  if (path === '/admin/print/') {
    if (!owner(request,env)) return html(adminPage(request.headers.has('oai-authenticated-user-id')?'denied':'login'),403,{privatePage:true});
    const ids=[...new Set((url.searchParams.get('ids')||'').split(',').filter(Boolean))];
    if (!ids.length || ids.length>100 || ids.some(id=>!/^AF-[A-Z0-9-]{1,50}$/i.test(id)))
      return html(errorPage('Sélection invalide','Sélectionne entre 1 et 100 commandes à imprimer.'),400,{privatePage:true});
    await ensureSeed(env.DB);
    const rows=await all(env.DB,`SELECT o.id,o.created,o.status,o.name,o.phone,o.city,o.address,o.note,o.items,o.subtotal,o.shipping,o.total,
      printf('AF-%06d',s.serial) AS serial FROM json_each(?) j JOIN orders o ON o.id=j.value JOIN order_serials s ON s.order_id=o.id ORDER BY CAST(j.key AS INTEGER)`,JSON.stringify(ids));
    if(rows.length!==ids.length) return html(errorPage('Commande introuvable','Actualise la sélection et réessaie.'),404,{privatePage:true});
    const format=url.searchParams.get('format')==='a4'?'a4':'label';
    const settings=JSON.parse((await one(env.DB,"SELECT value FROM settings WHERE key='store'")).value);
    return html(printOrders(rows.map(o=>({...o,items:JSON.parse(o.items)})),url.origin,format,settings),200,{privatePage:true});
  }
  if (path.startsWith('/media/')) {
    const key=path.slice('/media/'.length);
    if (!/^[a-z0-9-]+\.(?:jpg|png|webp)$/.test(key)) return new Response(null,{status:404});
    const object=env.BUCKET && await env.BUCKET.get(key);
    if (!object) return new Response(null,{status:404});
    const mediaHeaders=new Headers({'Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff','ETag':object.httpEtag});
    object.writeHttpMetadata(mediaHeaders);
    mediaHeaders.set('Content-Length',String(object.size));
    return new Response(request.method==='HEAD'?null:object.body,{headers:mediaHeaders});
  }
  if (path.startsWith('/assets/') || ['/style.css','/app.js','/admin.js','/admin.css'].includes(path)) {
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Asset indisponible.',{status:503});
  }
  if (path==='/robots.txt') return new Response('User-agent: *\nDisallow: /admin/\nDisallow: /api/\n');
  if (path==='/catalog.js') {
    const {products,groups,settings}=await catalogData(env.DB);
    return new Response(`window.AF_CATALOG=${JSON.stringify(products)};window.AF_CATEGORIES=${JSON.stringify(groups)};window.AF_SETTINGS=${JSON.stringify({open:settings.open,shipping:settings.shipping,freeShipping:settings.freeShipping})};`,{headers:{...responseHeaders,'Content-Type':'application/javascript;charset=UTF-8'}});
  }
  if (path!=='/' && !path.endsWith('/') && /^\/(?:boutique|livraison|confidentialite|(?:produits|categories)\/[a-z0-9-]+)$/.test(path)) {
    url.pathname+='/';
    return Response.redirect(url,308);
  }
  const old=oldPaths.get(path.match(/^\/produits\/([a-z0-9-]+)\/$/)?.[1]);
  if (old) return Response.redirect(new URL(`/categories/${old}/`,url),302);
  if (/^\/(?:$|(?:boutique|livraison|confidentialite)\/$|(?:produits|categories)\/[a-z0-9-]+\/$)/.test(path)) {
    const page=storefront(path,await catalogData(env.DB),url.origin);
    if (page) return html(request.method==='HEAD'?null:page);
  }
  return html(errorPage('Page introuvable','Ce lien ne correspond à aucune page de la boutique.'),404);
}

export default {
  async fetch(request,env) {
    try { return await route(request,env); }
    catch (error) {
      const status=error.status || 503;
      const message=error.status ? error.message : 'La boutique est momentanément indisponible.';
      if (!error.status) console.error('Store request failed',error.message);
      if (new URL(request.url).pathname.startsWith('/api/')) return json({error:message},status);
      return html(errorPage('Boutique indisponible',message),status,{privatePage:new URL(request.url).pathname.startsWith('/admin')});
    }
  }
};
