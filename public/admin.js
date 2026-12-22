'use strict';

const main = document.querySelector('#main');
const modal = document.querySelector('#admin-dialog');
const dialogBody = document.querySelector('#dialog-body');
const toast = document.querySelector('#toast');
const statusNames = {pending:'À confirmer',confirmed:'Confirmée',shipped:'Expédiée',delivered:'Livrée',cancelled:'Annulée'};
const transitions = {pending:['confirmed','cancelled'],confirmed:['shipped','cancelled'],shipped:['delivered','cancelled'],delivered:[],cancelled:[]};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = value => `<data class="price" value="${Number(value)}">${new Intl.NumberFormat('fr-MA',{maximumFractionDigits:2}).format(value)} DH</data>`;
const searchKey = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
const when = date => new Intl.DateTimeFormat('fr-MA',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(date.replace(' ','T')+'Z'));
const button = (label, attrs='', primary=false) => `<button type="button" class="button ${primary?'primary':'secondary'}" ${attrs}>${label}</button>`;
const submit = label => `<button type="submit" class="button primary">${label}</button>`;
const cell = (label, value) => `<td data-label="${label}"><div>${value}</div></td>`;
const badge = (label,tone='neutral') => `<span class="admin-badge" data-tone="${tone}">${label}</span>`;
const empty = (label, action='') => `<div class="admin-empty">${esc(label)}${action}</div>`;
const table = (labels,rows) => `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>${labels.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const field = (label,name,value='',attrs='') => `<label class="admin-field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const area = (label,name,value='',max=400) => `<label class="admin-field"><span>${label}</span><textarea name="${name}" rows="3" maxlength="${max}">${esc(value)}</textarea></label>`;
const checkbox = (label,name,checked) => `<label class="admin-check"><input type="checkbox" name="${name}" ${checked?'checked':''}><span>${label}</span></label>`;
const normalize = form => Object.fromEntries(new FormData(form));
const pageHead = (title,subtitle,actions='') => `<div class="admin-page-head"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="admin-actions">${actions}</div></div>`;

let data;
let active;
let orderFilter='';
let orderQuery='';
let scannedOrder=new URLSearchParams(location.search).get('order');
if(scannedOrder && /^AF-[A-Z0-9-]{1,50}$/i.test(scannedOrder)) orderQuery=scannedOrder;
else scannedOrder=null;
const selectedOrders=new Set();
let offset=0;
let notice;
let loadSequence=0;

async function api(route,payload,raw=false) {
  const options = payload === undefined ? {} : {
    method:'POST',headers:{'Content-Type':raw?payload.type:'application/json'},
    body:raw?payload:JSON.stringify(payload)
  };
  const response = await fetch('/api/admin/'+route, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'La demande a échoué.');
  return result;
}

function inform(message) {
  clearTimeout(notice);
  toast.textContent=message;
  toast.hidden=false;
  notice=setTimeout(()=>{toast.hidden=true;},3700);
}

async function dashboard() {
  const seq=++loadSequence;
  const published = data.products.filter(p=>p.active);
  const variants = published.flatMap(p=>p.variants.filter(v=>v.active).map(v=>({...v,product:p})));
  const low = variants.filter(v=>v.stock<=data.settings.lowStock).sort((a,b)=>a.stock-b.stock);
  const pending = data.stats.find(item=>item.status==='pending')?.count || 0;
  const revenue = data.stats.find(item=>item.status==='delivered')?.value || 0;
  const stat = (label,value,detail) => `<div class="admin-stat"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`;
  main.innerHTML = pageHead('Tableau de bord','Suivi du catalogue, du stock et des commandes.',button('Actualiser','data-refresh')+button('Ajouter un produit','data-product=""',true))+
    `<div class="admin-stats">${stat('Produits publiés',published.length,`${data.products.length} dans le catalogue`)}${stat('Stock faible',low.length,`Seuil de ${data.settings.lowStock} unités`)}${stat('Commandes à confirmer',pending,'Paiement à la livraison')}${stat('Ventes livrées',money(revenue/100),'Total des commandes livrées')}</div>
    <section class="admin-panel"><div class="panel-head"><h2>Commandes récentes à confirmer</h2><a class="text-link" href="#orders">Toutes les commandes</a></div><div id="recent-orders" class="admin-loading">Chargement…</div></section>
    <section class="admin-panel"><div class="panel-head"><h2>Stock à vérifier</h2><a class="text-link" href="#inventory">Gérer le stock</a></div>
    ${low.length?table(['Produit','Variante','Stock'],low.slice(0,8).map(v=>`<tr>${cell('Produit',esc(v.product.name))}${cell('Variante',esc(v.label||'Standard'))}${cell('Stock',badge(v.stock,v.stock?'warn':'danger'))}</tr>`)):empty('Aucun produit sous le seuil de stock.')}</section>
    <section class="admin-panel"><div class="panel-head"><div><h2>État de la boutique</h2><p>${data.settings.open?'Les commandes sont acceptées pour les produits en stock.':'Les commandes sont suspendues.'}</p></div><a class="text-link" href="#settings">Modifier les réglages</a></div></section>`;
  const result=await api('orders?status=pending&offset=0');
  if(active!=='dashboard'||seq!==loadSequence) return;
  data.orders=result.orders;
  const recent=document.querySelector('#recent-orders');
  if(!recent) return;
  recent.classList.remove('admin-loading');
  recent.innerHTML=result.orders.length?ordersTable(result.orders.slice(0,5)):empty('Aucune commande à confirmer.');
}

function finder(id,placeholder) {
  return `<label class="admin-field admin-filter"><span class="sr-only">${placeholder}</span><input type="search" id="${id}" placeholder="${placeholder}" autocomplete="off"></label>`;
}
function products() {
  main.innerHTML = pageHead('Produits','Ajoute des références, modifie les fiches et choisis les produits à afficher.',button('Ajouter un produit','data-product=""',true))+
    `<section class="admin-panel"><div class="panel-head">${finder('filter-products','Rechercher un produit…')}</div><div id="admin-results"></div></section>`;
  const input=document.querySelector('#filter-products');
  const render=()=>{
    const filtered=data.products.filter(p=>searchKey(p.name+' '+p.brand+' '+p.id).includes(searchKey(input.value)));
    document.querySelector('#admin-results').innerHTML=filtered.length?table(['Produit','Catégorie','Prix','Stock','État','Action'],filtered.map(p=>{
      const stock=p.variants.filter(v=>v.active).reduce((sum,v)=>sum+v.stock,0);
      return `<tr>${cell('Produit',`<div class="admin-product"><img src="${esc(p.image)}" width="42" height="42" alt=""><div><strong>${esc(p.name)}</strong><small>${esc(p.brand)}</small></div></div>`)}
      ${cell('Catégorie',esc(data.groups[p.group].name))}${cell('Prix',p.price===null?'Prix à venir':money(p.price))}${cell('Stock',stock)}${cell('État',badge(p.active?'Publié':'Masqué',p.active?'good':'neutral'))}
      ${cell('Action',button('Modifier',`data-product="${p.id}" aria-label="Modifier ${esc(p.name)}"`))}</tr>`;
    })):empty('Aucun produit trouvé.');
  };
  input.addEventListener('input', render);
  render();
}
function categories() {
  main.innerHTML = pageHead('Catégories','Organise les gammes de la boutique et leur ordre d’affichage.',button('Ajouter une catégorie','data-category=""',true))+
    `<section class="admin-panel">${table(['Catégorie','Produits','Ordre','Action'],Object.entries(data.groups).map(([id,c])=>`<tr>
      ${cell('Catégorie',`<span class="category-mark" style="--mark:${c.color}"></span><strong>${esc(c.name)}</strong>`)}
      ${cell('Produits',data.products.filter(p=>p.group===id).length)}${cell('Ordre',c.sort)}
      ${cell('Action',button('Modifier',`data-category="${id}"`))}</tr>`))}</section>`;
}
function stock() {
  main.innerHTML=pageHead('Stock','Ajuste les quantités par variante et consulte l’historique.',button('Historique des mouvements','data-history'))+
    `<section class="admin-panel"><div class="panel-head">${finder('filter-stock','Rechercher dans le stock…')}<label class="admin-check"><input type="checkbox" id="stock-low">Stock faible uniquement</label></div><div id="admin-results"></div></section>`;
  const input=document.querySelector('#filter-stock'),low=document.querySelector('#stock-low');
  const variants=data.products.flatMap(p=>p.variants.filter(v=>v.active).map(v=>({...v,product:p})));
  const render=()=>{
    const shown=variants.filter(v=>(!low.checked||v.stock<=data.settings.lowStock)&&searchKey(v.product.name+' '+v.product.brand+' '+v.label).includes(searchKey(input.value)));
    document.querySelector('#admin-results').innerHTML=shown.length?table(['Produit','Variante','Quantité','Action'],shown.map(v=>`<tr>${cell('Produit',`<strong>${esc(v.product.name)}</strong>`)}${cell('Variante',esc(v.label||'Standard'))}${cell('Quantité',badge(v.stock,!v.stock?'danger':v.stock<=data.settings.lowStock?'warn':'good'))}${cell('Action',button('Ajuster',`data-stock="${v.id}" aria-label="Ajuster ${esc(v.product.name+' '+v.label)}"`))}</tr>`)):empty('Aucune référence trouvée.');
  };
  input.addEventListener('input',render);
  low.addEventListener('change',render);
  render();
}
const orderedName = item => [item.name,item.label].filter(Boolean).join(' — ');
const orderProducts = order => order.items.map(item => `<div class="order-product-line"><strong>${item.quantity} × ${esc(orderedName(item))}</strong>${item.size ? `<small>${esc(item.size)}</small>` : ''}</div>`).join('');
const printLink=ids=>'/admin/print/?'+new URLSearchParams({ids:ids.join(',')});
const rowPrint=o=>`<a class="button secondary print-link" href="${esc(printLink([o.id]))}" target="_blank" rel="noopener" aria-label="Imprimer ${esc(o.serial)}">Imprimer</a>`;
function ordersTable(orders,selectable=false) {
  const labels=['N° série','Client','Produit(s)','Total','Statut','Action'];
  return table(selectable?['Sélection',...labels]:labels,orders.map(o=>`<tr>
    ${selectable?cell('Sélection',`<label class="admin-check order-check"><input type="checkbox" data-select-order="${esc(o.id)}" aria-label="Sélectionner ${esc(o.serial)}" ${selectedOrders.has(o.id)?'checked':''}></label>`):''}
    ${cell('N° série',`<strong>${esc(o.serial)}</strong><small>Réf. ${esc(o.id)}</small><small>${when(o.created)}</small>`)}
    ${cell('Client',`<strong>${esc(o.name)}</strong><small><a class="text-link" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></small><small>${esc(o.city)}</small>`)}
    ${cell('Produit(s)',orderProducts(o))}
    ${cell('Total',money(o.total/100))}
    ${cell('Statut',badge(statusNames[o.status],o.status==='cancelled'?'danger':o.status==='delivered'?'good':'neutral'))}
    ${cell('Action',`<div class="order-actions">${button('Détails',`data-order="${esc(o.id)}"`)}${rowPrint(o)}</div>`)}</tr>`));
}
function updatePrintSelection() {
  const link=document.querySelector('#print-selected'), count=document.querySelector('#print-count');
  if(!link||!count) return;
  count.textContent=`${selectedOrders.size} sélectionnée${selectedOrders.size===1?'':'s'}`;
  link.href=selectedOrders.size?printLink([...selectedOrders]):'#orders';
  link.setAttribute('aria-disabled',String(!selectedOrders.size));
  link.classList.toggle('is-disabled',!selectedOrders.size);
  const clear=document.querySelector('#clear-selection');
  if(clear) clear.disabled=!selectedOrders.size;
  const inputs=[...document.querySelectorAll('[data-select-order]')];
  for(const input of inputs) input.checked=selectedOrders.has(input.dataset.selectOrder);
  const all=document.querySelector('#select-visible');
  if(all) {all.checked=inputs.length>0&&inputs.every(i=>i.checked);all.indeterminate=inputs.some(i=>i.checked)&&!all.checked;all.disabled=!inputs.length;}
}
async function orders() {
  const seq=++loadSequence;
  main.innerHTML=pageHead('Commandes','Confirme les commandes, imprime les étiquettes et prépare les expéditions.',button('Actualiser','data-refresh'))+
    `<section class="admin-panel"><div class="panel-head order-filters"><label class="admin-field admin-filter"><span>Statut</span><select id="order-filter"><option value="">Toutes les commandes</option>${Object.entries(statusNames).map(([key,label])=>`<option value="${key}" ${key===orderFilter?'selected':''}>${label}</option>`).join('')}</select></label>
    <form id="order-search" class="order-search"><label class="admin-field"><span>Rechercher une commande</span><input name="q" type="search" placeholder="N° série, référence, nom ou téléphone" value="${esc(orderQuery)}" maxlength="100"></label><button class="button secondary" type="submit">Rechercher</button></form></div>
    <div class="order-print-toolbar"><label class="admin-check"><input id="select-visible" type="checkbox" disabled> Sélectionner cette page</label><span id="print-count" aria-live="polite">0 sélectionnée</span><button class="button secondary" type="button" id="clear-selection">Effacer</button><a class="button primary print-link" id="print-selected" target="_blank" rel="noopener" href="#orders">Imprimer la sélection</a></div>
    <div id="admin-results" class="admin-loading">Chargement des commandes…</div></section>`;
  document.querySelector('#order-filter').addEventListener('change',event=>{orderFilter=event.target.value;offset=0;refreshView();});
  document.querySelector('#order-search').addEventListener('submit',event=>{event.preventDefault();orderQuery=new FormData(event.target).get('q').trim();offset=0;refreshView();});
  document.querySelector('#clear-selection').addEventListener('click',()=>{selectedOrders.clear();updatePrintSelection();});
  document.querySelector('#print-selected').addEventListener('click',event=>{if(!selectedOrders.size)event.preventDefault();});
  document.querySelector('#select-visible').addEventListener('change',event=>{
    for(const input of document.querySelectorAll('[data-select-order]')){
      if(event.target.checked&&selectedOrders.size<100) selectedOrders.add(input.dataset.selectOrder);
      else if(!event.target.checked) selectedOrders.delete(input.dataset.selectOrder);
    }
    if(event.target.checked&&selectedOrders.size===100) inform('Maximum de 100 commandes par impression.');
    updatePrintSelection();
  });
  updatePrintSelection();
  const result=await api('orders?'+new URLSearchParams({status:orderFilter,offset,q:orderQuery}));
  if (active!=='orders'||seq!==loadSequence) return;
  data.orders=result.orders;
  const shown=document.querySelector('#admin-results');
  shown.classList.remove('admin-loading');
  shown.innerHTML=result.orders.length?ordersTable(result.orders,true):empty('Aucune commande dans cette vue.');
  if (offset || result.more) shown.insertAdjacentHTML('beforeend',`<div class="admin-pagination">${offset?button('Précédentes','data-order-page="-30"'):''}${result.more?button('Suivantes','data-order-page="30"'):''}</div>`);
  updatePrintSelection();
}
function siteSettings() {
  const s=data.settings;
  main.innerHTML=pageHead('Site et livraison','Modifie l’accueil, les coordonnées publiques et les frais de livraison.')+
    `<form data-form="settings" class="admin-config">
      <section class="admin-panel form-panel"><h2>Page d’accueil</h2><div class="admin-form-grid">
        ${field('Bandeau','banner',s.banner,'maxlength="100"')}${field('Surtitre','eyebrow',s.eyebrow,'maxlength="65"')}
        ${field('Ligne du titre','headline',s.headline,'required maxlength="42"')}${field('Ligne bleue','headlineAccent',s.headlineAccent,'required maxlength="42"')}
      </div>${area('Introduction','heroText',s.heroText,250)}</section>
      <section class="admin-panel form-panel"><h2>Livraison et disponibilité</h2>${checkbox('Accepter les commandes en ligne', 'open',s.open)}
        <div class="admin-form-grid">${field('Frais de livraison (DH)','shipping',s.shipping/100,'type="number" min="0" max="1000" step="0.01" required')}
        ${field('Livraison offerte à partir de (DH, 0 pour désactiver)','freeShipping',s.freeShipping/100,'type="number" min="0" max="100000" step="0.01" required')}
        ${field('Alerte sous ce seuil de stock','lowStock',s.lowStock,'type="number" min="0" max="9999" required')}
        ${field('Téléphone public','phone',s.phone,'type="tel" maxlength="30"')}${field('Email public','contact',s.contact,'type="email" maxlength="120"')}</div>
        ${area('Informations de livraison','delivery',s.delivery,850)}
      </section>
      <div class="admin-form-footer"><p class="form-error" role="alert" hidden></p>${submit('Enregistrer les réglages')}</div>
    </form>`;
}

const views={dashboard,products,categories,inventory:stock,orders,settings:siteSettings};
async function refreshView() {
  const tab=scannedOrder?'orders':location.hash.slice(1);
  active=Object.hasOwn(views,tab)?tab:'dashboard';
  for (const link of document.querySelectorAll('[data-admin-tab]')) {
    if (link.dataset.adminTab===active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  try { await views[active](); }
  catch (error) { main.innerHTML=empty(error.message,button('Réessayer','data-retry')); }
}
async function refresh() {
  try {
    data=await api('data'); await refreshView();
    if(scannedOrder){
      const id=scannedOrder;scannedOrder=null;
      history.replaceState(null,'','/admin/#orders');
      try {
        const {order}=await api('order?'+new URLSearchParams({id}));
        if(!data.orders?.some(o=>o.id===order.id)) data.orders=[...(data.orders||[]),order];
        orderDetails(order.id);
      }catch(error){inform(error.message);}
    }
  }
  catch (error) { main.innerHTML=empty(error.message,button('Réessayer','data-retry')); }
}

function openDialog(title,content) {
  dialogBody.innerHTML=`<div class="admin-dialog-head"><h2 id="admin-dialog-title">${esc(title)}</h2><button class="icon-button" type="button" data-close-dialog aria-label="Fermer">×</button></div>${content}`;
  modal.setAttribute('aria-labelledby','admin-dialog-title');
  if (!modal.open) modal.showModal();
  modal.scrollTop=0;
}
const footer = label => `<div class="admin-form-footer"><p class="form-error" role="alert" hidden></p>${submit(label)}</div>`;
function image(name,url,label) {
  return `<div class="image-control" data-image-control><input type="hidden" name="${name}" value="${esc(url)}"><img src="${url?esc(url):'/assets/icon.png'}" alt="" width="56" height="56">
    <label class="image-picker">${label}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="${label}"></label><span data-upload-status role="status"></span>${name==='variant-image'?button('Réinitialiser','data-clear-image'):''}</div>`;
}
function variantEditor(v={}) {
  return `<div class="variant-editor" data-variant data-id="${esc(v.id)}">${field('Libellé','variant-label',v.label,'maxlength="70" placeholder="Standard, Chocolat, Vanille…"')}
    ${image('variant-image',v.image,'Photo de variante')}${button('Retirer la variante','data-remove-variant')}</div>`;
}
function productEditor(id) {
  const p=data.products.find(item=>item.id===id)||{variants:[],active:false};
  const variants=p.variants.filter(v=>v.active);
  openDialog(id?'Modifier le produit':'Ajouter un produit',`<form class="dialog-form" data-form="products" data-id="${esc(id)}" data-revision="${p.revision||0}">
    <div class="admin-form-grid">${field('Nom du produit','name',p.name,'required maxlength="120"')}${field('Marque','brand',p.brand,'required maxlength="80"')}
      <label class="admin-field"><span>Catégorie</span><select name="group" required>${Object.entries(data.groups).map(([key,c])=>`<option value="${key}" ${key===p.group?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
      ${field('Type','type',p.type,'required maxlength="75"')}${field('Prix (DH)','price',p.price,`type="number" min="0.01" max="99999.99" step="0.01" ${p.price===null?'placeholder="Prix à venir"':'required'}`)}
      ${field('Format','size',p.size,'maxlength="45"')}${id?'':field('Adresse courte (facultatif)','slug','','maxlength="85"')}</div>
    ${area('Description','description',p.description,4000)}${image('image',p.image,'Téléverser la photo principale')}
    <div class="admin-checks">${checkbox('Publier dans la boutique','active',p.active)}${checkbox('Afficher sur l’accueil','featured',p.featured)}</div>
    <div class="panel-head variant-heading"><h3>Variantes</h3>${button('Ajouter une variante','data-add-variant')}</div>
    <div data-variants>${(variants.length?variants:[{}]).map(variantEditor).join('')}</div>
    ${p.variants.some(v=>!v.active)?`<div class="variant-archived"><small>Variantes archivées</small>${p.variants.filter(v=>!v.active).map(v=>button(esc((v.label||'Standard')+' · Restaurer'),`data-restore-variant="${v.id}"`)).join('')}</div>`:''}
    <p class="field-hint">Après l’enregistrement, ajuste les quantités dans Stock.</p>
    ${footer('Enregistrer le produit')}</form>`);
}
function categoryEditor(id) {
  const c=data.groups[id]||{sort:Object.keys(data.groups).length,color:'#2359f6'};
  openDialog(id?'Modifier la catégorie':'Ajouter une catégorie',`<form class="dialog-form" data-form="categories" data-id="${esc(id)}">
  ${field('Nom','name',c.name,'required maxlength="70"')}${field('Sous-titre','short',c.short,'maxlength="110"')}${area('Description','text',c.text)}
  <div class="admin-form-grid">${field('Ordre','sort',c.sort,'required type="number" min="0" max="1000"')}${field('Couleur','color',c.color,'type="color"')}</div>${footer('Enregistrer la catégorie')}</form>`);
}
function stockEditor(id) {
  const product=data.products.find(p=>p.variants.some(v=>v.id===id));
  const v=product.variants.find(v=>v.id===id);
  openDialog('Ajuster le stock',`<form class="dialog-form" data-form="stock" data-id="${v.id}"><p><strong>${esc(product.name)}</strong> · ${esc(v.label||'Standard')}</p>
    <p>Stock actuel <b>${v.stock}</b></p>${field('Ajustement (+ ajouter, − retirer)','delta','','type="number" required min="-99999" max="99999" placeholder="Ex. 10 ou -2"')}${field('Motif','reference','','maxlength="100" placeholder="Ex. Réception de marchandises"')}${footer('Enregistrer le mouvement')}</form>`);
}
async function stockHistory() {
  openDialog('Mouvements de stock','<div class="dialog-form">Chargement…</div>');
  const {history}=await api('inventory');
  if (!modal.open||document.querySelector('#admin-dialog-title')?.textContent!=='Mouvements de stock') return;
  openDialog('Mouvements de stock',history.length?table(['Produit','Mouvement','Solde'],history.map(row=>`<tr>${cell('Produit',`<strong>${esc(row.name)}</strong><small>${esc(row.label||'Standard')}</small>`)}${cell('Mouvement',`${row.delta>0?'+':''}${row.delta} · ${esc(row.reason)}<small>${esc(row.reference)} · ${when(row.created)}</small>`)}${cell('Solde',row.balance)}</tr>`)):empty('Aucun mouvement enregistré.'));
}
function orderDetails(id) {
  const o=data.orders.find(item=>item.id===id);
  if (!o) return;
  const choices=transitions[o.status];
  openDialog('Commande '+o.serial,`<div class="dialog-form order-detail"><div class="order-detail-top"><div><strong>${esc(o.serial)}</strong><small>Réf. ${esc(o.id)}</small><p>${badge(statusNames[o.status])} <small>${when(o.created)}</small></p></div>${rowPrint(o)}</div>
    <dl class="customer-details"><div><dt>Client</dt><dd>${esc(o.name)}</dd></div><div><dt>Téléphone</dt><dd><a class="text-link" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd></div>
    <div><dt>Ville</dt><dd>${esc(o.city)}</dd></div><div><dt>Adresse complète</dt><dd class="preserve-lines">${esc(o.address)}</dd></div><div><dt>Paiement</dt><dd>En espèces à la livraison</dd></div>${o.note?`<div><dt>Note</dt><dd>${esc(o.note)}</dd></div>`:''}</dl>
    <h3>Articles commandés</h3><ul class="admin-order-lines">${o.items.map(i=>`<li><span><strong>${esc(orderedName(i))}</strong><small>${[i.brand,i.size].filter(Boolean).map(esc).join(' · ')}</small><small>${i.quantity} × ${money(i.price/100)}</small></span><strong>${money(i.price*i.quantity/100)}</strong></li>`).join('')}
    <li><span>Sous-total</span><strong>${money(o.subtotal/100)}</strong></li><li><span>Livraison</span><strong>${money(o.shipping/100)}</strong></li><li><strong>Total à la livraison</strong><strong>${money(o.total/100)}</strong></li></ul>
    ${choices.length?`<form data-form="order-status" data-id="${o.id}" data-previous="${o.status}"><label class="admin-field"><span>Nouveau statut</span><select name="status" required><option value="">Choisir…</option>${choices.map(k=>`<option value="${k}">${statusNames[k]}</option>`).join('')}</select></label>
    <p class="field-hint">Une annulation remet les articles dans le stock.</p>${footer('Mettre à jour')}</form>`:''}</div>`);
}

document.addEventListener('click',async event=>{
  const b=event.target.closest('button');
  if (!b) return;
  const d=b.dataset;
  if (b.hasAttribute('data-retry') || b.hasAttribute('data-refresh')) { refresh(); return; }
  if (!data) return;
  if (b.hasAttribute('data-close-dialog')) modal.close();
  if (d.product!==undefined) productEditor(d.product);
  if (d.category!==undefined) categoryEditor(d.category);
  if (d.stock) stockEditor(d.stock);
  if (d.order) orderDetails(d.order);
  if (d.orderPage) {offset+=Number(d.orderPage);refreshView();}
  if (b.hasAttribute('data-history')) try { await stockHistory(); } catch (error) {openDialog('Mouvements de stock',empty(error.message));}
  if (b.hasAttribute('data-add-variant')) {
    const list=dialogBody.querySelector('[data-variants]');
    if (list.children.length<16) list.insertAdjacentHTML('beforeend',variantEditor());
  }
  if (b.hasAttribute('data-remove-variant')) {
    const row=b.closest('[data-variant]');
    if (row.parentElement.children.length>1) row.remove();
    else inform('Garde au moins une variante.');
  }
  if (d.restoreVariant) {
    const product=data.products.find(p=>p.id===b.closest('form').dataset.id);
    const v=product.variants.find(v=>v.id===d.restoreVariant);
    const list=dialogBody.querySelector('[data-variants]');
    if (list.children.length<16) { list.insertAdjacentHTML('beforeend',variantEditor(v)); b.remove(); }
  }
  if (b.hasAttribute('data-clear-image')) {
    const control=b.closest('[data-image-control]');
    control.querySelector('[type=hidden]').value='';
    control.querySelector('img').src='/assets/icon.png';
  }
});

document.addEventListener('change',async event=>{
  const input=event.target;
  if(input.matches('[data-select-order]')) {
    if(input.checked&&selectedOrders.size<100) selectedOrders.add(input.dataset.selectOrder);
    else if(!input.checked) selectedOrders.delete(input.dataset.selectOrder);
    else inform('Maximum de 100 commandes par impression.');
    updatePrintSelection();return;
  }
  if (input.type!=='file'||!input.files[0]) return;
  const control=input.closest('[data-image-control]');
  const status=control.querySelector('[data-upload-status]');
  const save=input.form.querySelector('[type=submit]');
  const form=input.form;
  form.dataset.uploads=String(Number(form.dataset.uploads||0)+1);
  status.textContent='Envoi…';
  save.disabled=true;
  input.disabled=true;
  try {
    if (input.files[0].size>5_000_000) throw new Error('Choisis une image de 5 Mo maximum.');
    const {url}=await api('image',input.files[0],true);
    control.querySelector('[type=hidden]').value=url;
    control.querySelector('img').src=url;
    status.textContent='Photo ajoutée';
  } catch (error) { status.textContent=error.message; }
  finally {
    input.value='';
    input.disabled=false;
    form.dataset.uploads=String(Number(form.dataset.uploads)-1);
    save.disabled=Number(form.dataset.uploads)>0;
  }
});

document.addEventListener('submit',async event=>{
  const form=event.target;
  const route=form.dataset.form;
  if (!route) return;
  event.preventDefault();
  const save=form.querySelector('[type=submit]');
  if (save.disabled) return;
  const error=form.querySelector('.form-error');
  error.hidden=true;save.disabled=true;
  const body=normalize(form);
  if (form.dataset.id) body.id=form.dataset.id;
  if (route==='products') {
    body.revision=Number(form.dataset.revision);
    body.price=body.price===''?null:Math.round(Number(body.price)*100);
    body.active=Boolean(body.active);body.featured=Boolean(body.featured);
    body.variants=Array.from(form.querySelectorAll('[data-variant]'),row=>({id:row.dataset.id,label:row.querySelector('[name=variant-label]').value,image:row.querySelector('[name=variant-image]').value}));
  }
  if (route==='categories') body.sort=Number(body.sort);
  if (route==='stock') {body.variant=form.dataset.id;body.delta=Number(body.delta);}
  if (route==='settings') {
    body.open=Boolean(body.open);body.shipping=Math.round(Number(body.shipping)*100);
    body.freeShipping=Math.round(Number(body.freeShipping)*100);body.lowStock=Number(body.lowStock);
  }
  if (route==='order-status') body.previous=form.dataset.previous;
  try {
    const result=await api(route,body);
    if (modal.open) modal.close();
    await refresh();
    inform(route==='products'?'Produit enregistré. Stock modifiable dans l’onglet Stock.':'Modifications enregistrées.');
  } catch (failure) {error.textContent=failure.message;error.hidden=false;}
  finally {save.disabled=false;}
});
window.addEventListener('hashchange',()=>{if(data)refreshView();});
refresh();
