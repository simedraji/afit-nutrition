import QRCode from './vendor/qr/index.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('fr-MA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100)+' DH';
const when=value=>new Intl.DateTimeFormat('fr-MA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(value.replace(' ','T')+'Z'));
const statuses={pending:'À confirmer',confirmed:'Confirmée',shipped:'Expédiée',delivered:'Livrée',cancelled:'Annulée'};
// Create the QR entirely on the server; the payload is an authenticated order URL,
// not personal customer data. Four-module quiet zone and error correction M.
export function orderQr(serial, origin, id) {
  const url=new URL('/admin/',origin);
  url.searchParams.set('order',id);
  const qr=new QRCode(-1,0);
  qr.addData(url.href);
  qr.make();
  const size=qr.getModuleCount(), outer=size+8;
  let path='';
  for(let row=0;row<size;row++) for(let col=0;col<size;col++) {
    if(qr.isDark(row,col)) path+=`M${col+4} ${row+4}h1v1h-1z`;
  }
  return `<svg class="qr-code" viewBox="0 0 ${outer} ${outer}" role="img" aria-label="QR Code ${esc(serial)}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${path}"/></svg>`;
}
const logo='<div class="print-brand"><img src="/assets/afit-logo.webp" alt="AFIT Nutrition" width="480" height="201"></div>';
export function printOrders(orders,origin,format="label",settings={}) {
  const isLabel=format==="label";
  const labels=orders.map(o=>`<article class="shipping-label"><header class="label-header">${logo}<div><h1>Étiquette d’expédition</h1><small>${esc(when(o.created))}</small></div></header>
  <section class="label-recipient"><h2>DESTINATAIRE</h2><strong class="recipient-name">${esc(o.name)}</strong><p class="recipient-phone">${esc(o.phone)}</p><p class="recipient-city">${esc(o.city)}</p><p class="address">${esc(o.address)}</p></section>
  <div class="label-payment"><span>Paiement à la livraison</span><strong>${esc(money(o.total))}</strong></div>
  <section class="label-identification">${orderQr(o.serial,origin,o.id)}<div><small>N° DE COMMANDE</small><strong>${esc(o.serial)}</strong><small>Réf. ${esc(o.id)}</small><small>${o.items.reduce((n,i)=>n+i.quantity,0)} article(s)</small></div></section>
  <footer>AFIT Nutrition${settings.phone?' · '+esc(settings.phone):''}</footer></article>`).join('');
  const sheets=orders.map(o=>`<article class="order-sheet">
    <header><div>${logo}<h1>Bon de commande</h1><div>${esc(when(o.created))} · ${esc(statuses[o.status])}</div></div>
      <div class="serial">${orderQr(o.serial,origin,o.id)}<strong>${esc(o.serial)}</strong><small>Référence client : ${esc(o.id)}</small></div>
    </header>
    <section class="details"><div><h2>Client et livraison</h2><strong>${esc(o.name)}</strong><p>${esc(o.phone)}</p><p>${esc(o.city)}</p><p class="address">${esc(o.address)}</p></div>
    <div><h2>Paiement</h2><p>Espèces à la livraison</p><strong class="amount">${esc(money(o.total))}</strong>${o.note?`<h2>Note de livraison</h2><p class="address">${esc(o.note)}</p>`:''}</div></section>
    <h2>Articles commandés</h2>
    <table><thead><tr><th>Produit / variante</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>
    ${o.items.map(i=>`<tr><td><strong>${esc([i.name,i.label].filter(Boolean).join(' — '))}</strong><small>${esc([i.brand,i.size].filter(Boolean).join(' · '))}</small></td><td>${i.quantity}</td><td>${esc(money(i.price))}</td><td>${esc(money(i.price*i.quantity))}</td></tr>`).join('')}
    </tbody></table>
    <dl class="totals"><div><dt>Sous-total</dt><dd>${esc(money(o.subtotal))}</dd></div><div><dt>Livraison</dt><dd>${esc(money(o.shipping))}</dd></div><div class="total"><dt>Total à encaisser</dt><dd>${esc(money(o.total))}</dd></div></dl>
  </article>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Impression des commandes | AFIT Nutrition</title>
  <style>
  *{box-sizing:border-box}body{margin:0;background:#edf0f5;color:#111827;font:15px/1.45 system-ui,sans-serif}.toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:#fff;padding:14px 22px;border-bottom:1px solid #d6dbe4}.toolbar strong{margin-right:auto}.toolbar a{color:#2043cf}.toolbar button{border:0;background:#1648f7;color:#fff;font:inherit;font-weight:700;padding:12px 18px;border-radius:6px;cursor:pointer}.order-sheet{background:white;width:min(210mm,calc(100% - 24px));margin:20px auto;padding:12mm;box-shadow:0 2px 14px #18234120;overflow-wrap:anywhere}header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;border-bottom:2px solid #111827;padding-bottom:22px}.brand{font-size:24px;letter-spacing:.02em}.brand span{font-size:14px}.serial{width:43%;max-width:260px;text-align:center;flex:none;display:grid;gap:3px;justify-items:center}.serial strong{font-size:18px;letter-spacing:1px}.serial small{font-size:12px}.qr-code{display:block;width:100%;height:auto;max-width:95px}.print-brand{background:#fff;display:inline-flex;padding:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}.print-brand img{display:block;width:133px;height:auto;filter:brightness(0)}h1{font-size:25px;margin:12px 0 2px}h2{font-size:15px;margin:0 0 8px}p{margin:3px 0}.details{display:grid;grid-template-columns:1fr 1fr;gap:24px;padding:20px 0;border-bottom:1px solid #d4d8df;margin-bottom:20px}.address{white-space:pre-wrap}.amount{display:block;font-size:19px;margin-bottom:14px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:10px 6px;text-align:right;border-bottom:1px solid #d4d8df;vertical-align:top}th:first-child,td:first-child{text-align:left;width:55%}td small{display:block;color:#444}.totals{margin:18px 0 0 auto;max-width:320px;break-inside:avoid}.totals div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #ddd}.totals dd{margin:0;font-weight:600}.totals .total{font-size:18px;font-weight:800;border-bottom:2px solid black}.order-sheet:last-child{margin-bottom:25px}
  @media(max-width:550px){.order-sheet{padding:18px}.details{grid-template-columns:1fr;gap:16px}header{gap:10px}h1{font-size:19px}.serial strong{font-size:14px}th,td{padding:6px 3px;font-size:11px}.toolbar{padding:12px}}
  /* Shipment label: one physical 100 × 150 mm label, no private product details. */
  .shipping-label{width:min(100mm,calc(100% - 24px));min-height:149mm;margin:20px auto;background:#fff;padding:4mm;border:1px solid #c2c8d1;box-shadow:0 2px 14px #18234120;overflow-wrap:anywhere;font-size:12px;display:flex;flex-direction:column;gap:3mm}
  .label-header{border-bottom:1px solid black;display:flex;align-items:center;justify-content:space-between;gap:3mm;padding-bottom:2mm}
  .label-header .print-brand{flex:none;padding:0}.label-header .print-brand img{width:29mm;height:auto}
  .label-header h1{font-size:13px;margin:0 0 2px;line-height:1.2}.label-header small{font-size:10px}
  .label-recipient h2{font-size:10px;letter-spacing:1px;margin:0 0 2mm}
  .recipient-name{font-size:16px;line-height:1.2;display:block}.recipient-phone{font-size:15px;font-weight:750;margin:1mm 0}
  .recipient-city{font-size:16px;font-weight:750;line-height:1.25}.label-recipient .address{line-height:1.25;margin:1mm 0 0;font-size:12px}
  .label-payment{border:2px solid black;padding:2.5mm;display:flex;justify-content:space-between;align-items:center;gap:2mm}
  .label-payment span{font-size:11px;font-weight:750}.label-payment strong{font-size:19px;white-space:nowrap}
  .label-identification{display:flex;gap:3mm;align-items:center;border-top:1px solid black;padding-top:2mm;margin-top:auto}
  .label-identification .qr-code{width:34mm;max-width:34mm;flex:none}.label-identification div{display:grid;gap:1mm;min-width:0}.label-identification strong{font-size:17px;letter-spacing:.3px}.label-identification small{font-size:10px}
  .shipping-label footer{font-size:10px;color:#303030;border-top:1px solid #ccc;padding-top:1mm}
  @page{size:${isLabel?'100mm 150mm':'A4'};margin:${isLabel?'0':'12mm'}}
  @media print{.shipping-label{width:100mm;min-height:149mm;margin:0!important;box-shadow:none;border:0;padding:4mm;break-after:page}.shipping-label:last-child{break-after:auto}.label-identification,.label-payment,.label-header{break-inside:avoid}.label-identification .qr-code{width:34mm;max-width:34mm}.label-header h1{font-size:13px}.shipping-label .label-recipient .address{font-size:12px}}
  @media print{body{background:white;color:black;font-size:12pt}.toolbar{display:none!important}.order-sheet{width:auto;max-width:none;margin:0!important;padding:0;box-shadow:none;break-after:page}.order-sheet:last-child{break-after:auto}header,.details,.totals,tr{break-inside:avoid}thead{display:table-header-group}th,td{font-size:10pt}.details{grid-template-columns:1fr 1fr}.serial{width:85mm}h1{font-size:20pt}.qr-code{width:25mm;max-width:none}html,body{height:auto}}
  </style></head><body><div class="toolbar"><strong>${orders.length} commande${orders.length===1?'':'s'} · ${isLabel?'Étiquettes 100 × 150 mm':'Bons A4'}</strong><a href="?ids=${esc(encodeURIComponent(orders.map(o=>o.id).join(',')))}&amp;format=${isLabel?'a4':'label'}">${isLabel?'Bon de commande A4':'Étiquette d’expédition'}</a><a href="/admin/#orders">Retour aux commandes</a><button id="print-orders" type="button">Imprimer / PDF</button></div>${isLabel?labels:sheets}<script defer src="/assets/order-print.js"></script></body></html>`;
}
