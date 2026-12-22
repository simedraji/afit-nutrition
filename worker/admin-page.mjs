const logo = '<img src="/assets/afit-logo.webp" width="480" height="201" alt="AFIT Nutrition">';
const symbols = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  products:'<path d="m12 3 9 5-9 5-9-5 9-5Z M3 8v8l9 5 9-5V8 M12 13v8"/>',
  categories:'<path d="M4 5h16M4 12h16M4 19h16"/><circle cx="7" cy="5" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="19" r="2" fill="currentColor"/>',
  inventory:'<path d="M3 20h18M6 16v-4m6 4V4m6 12V8"/>',
  orders:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'
};
const icon = id => `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${symbols[id]}</svg>`;
const nav = [['dashboard','Vue d’ensemble'],['products','Produits'],['categories','Catégories'],['inventory','Stock'],['orders','Commandes'],['settings','Site et livraison']];
const signin = returnTo => '/signin-with-chatgpt?return_to='+encodeURIComponent(returnTo);
const signout = '/signout-with-chatgpt?return_to=%2Fadmin%2F';

export function adminPage(access,returnTo='/admin/') {
  const body = access === 'owner' ? `
    <a class="skip" href="#main">Aller au contenu</a>
    <header class="admin-header"><a class="admin-logo" href="/admin/" aria-label="AFIT, tableau de bord">${logo}</a><span>Administration</span>
    <div><a href="/" target="_blank" rel="noopener">Voir la boutique</a><a href="${signout}" target="_top">Déconnexion</a></div></header>
    <div class="admin-layout"><aside class="admin-sidebar"><nav aria-label="Espace de gestion">${nav.map(([id,label]) => `<a href="#${id}" data-admin-tab="${id}">${icon(id)}<span>${label}</span></a>`).join('')}</nav></aside>
      <main id="main" class="admin-main"><div class="admin-loading" role="status">Chargement de la boutique…</div></main></div>
    <dialog class="admin-dialog" id="admin-dialog"><div id="dialog-body"></div></dialog>
    <div class="admin-toast" id="toast" role="status" hidden></div>
    <script defer src="/admin.js?v=12"></script>` : `
    <main class="admin-gate"><div class="gate-card"><div class="gate-brand">${logo}</div><p>AFIT NUTRITION</p>
    <h1>Espace de gestion</h1>
    ${access === 'denied' ? `<p>Ce compte n’a pas accès à l’administration de la boutique.</p><a class="button primary" href="${signout}" target="_top">Changer de compte</a>` : `<p>Connecte-toi avec le compte propriétaire pour gérer les produits, le stock et les commandes.</p><a class="button primary" href="${signin(returnTo)}" target="_top">Continuer avec ChatGPT</a>`}
    <a class="gate-back" href="/">Revenir à la boutique</a></div></main>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow"><title>Administration | AFIT Nutrition</title>
  <link rel="icon" href="/assets/icon.png"><link rel="stylesheet" href="/style.css?v=9"><link rel="stylesheet" href="/admin.css?v=9">
  </head><body class="admin-body">${body}</body></html>`;
}
