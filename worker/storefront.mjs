const logo = '<img src="/assets/afit-logo.webp" width="480" height="201" alt="AFIT Nutrition">';
const headerLogo = `<span class="header-logo-art">${logo}<img class="header-logo-white" src="/assets/afit-logo.webp" width="480" height="201" alt="" aria-hidden="true"></span>`;
const icon = (name, size = 22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><use href="/assets/icons.svg#${name}"></use></svg>`;

const escape = input => String(input).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const money = amount => `<data class="price" value="${Number(amount)}">${new Intl.NumberFormat('fr-MA').format(amount)} DH</data>`;
const productPrice = amount => amount === null ? 'Prix à venir' : money(amount);
const categoryUrl = key => `/categories/${key}/`;
const productUrl = item => `/produits/${item.id}/`;
const imageUrl = (item, small = false) => {
  const url = item.image;
  return small && url.startsWith('/assets/products/') ? url.replace(/\.webp$/, '-small.webp') : url;
};

export function storefront(route, {products:collection, groups, settings}, origin) {
const featured = collection.filter(item => item.featured).slice(0,9);

const header = `
<a class="skip" href="#main">Aller au contenu</a>
${settings.banner ? `<div class="topbar">${icon('pin',14)} ${escape(settings.banner)}</div>` : ''}
<header class="header" id="header">
  <div class="shell header-inner">
    <a class="logo" href="/" aria-label="AFIT Nutrition, accueil">${headerLogo}</a>
    <nav class="desktop-nav" aria-label="Navigation principale">
      <a href="/" data-nav="home">Accueil</a>
      <a href="/boutique/" data-nav="shop">Boutique</a>
      <a href="/#categories" data-nav="categories">Catégories</a>
      <a href="/#guide" data-nav="guide">Guide</a>
    </nav>
    <div class="header-actions">
      <button class="icon-button" type="button" data-open="search" aria-label="Rechercher">${icon('search')}</button>
      <button class="icon-button bag-button" type="button" data-open="cart" aria-label="Panier, 0 article">${icon('bag')} <span class="bag-count" data-cart-total>0</span></button>
      <button class="icon-button menu-button" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mobile-nav">${icon('menu')}</button>
    </div>
  </div>
  <nav class="mobile-nav" id="mobile-nav" aria-label="Navigation mobile" hidden>
    <a href="/">Accueil</a><a href="/boutique/">Boutique</a><a href="/#categories">Catégories</a><a href="/#guide">Guide</a>
  </nav>
</header>`;

const footer = `
<footer class="footer">
  <div class="shell footer-inner">
    <a class="logo" href="/" aria-label="AFIT Nutrition, accueil">${headerLogo}</a>
    <nav aria-label="Pied de page"><a href="/">Accueil</a><a href="/boutique/">Boutique</a><a href="/#categories">Catégories</a><a href="/#guide">Guide</a><a href="/livraison/">Livraison</a><a href="/confidentialite/">Confidentialité</a></nav>
    <small>© ${new Date().getUTCFullYear()} AFIT Nutrition</small>
  </div>
</footer>
<dialog class="dialog drawer" id="cart-dialog" aria-labelledby="cart-title">
  <div class="dialog-head"><h2 id="cart-title">Mon panier</h2><button class="icon-button" data-close aria-label="Fermer le panier">${icon('close')}</button></div>
  <div class="cart-content" id="cart-content"></div>
</dialog>
<dialog class="dialog search-dialog" id="search-dialog" aria-labelledby="search-title">
  <div class="dialog-head"><h2 id="search-title">Rechercher</h2><button class="icon-button" data-close aria-label="Fermer la recherche">${icon('close')}</button></div>
  <form class="search-body" id="search-form" action="/boutique/" method="get">
    <label class="search-field">${icon('search')}<span class="sr-only">Nom, marque ou type de produit</span><input id="search-input" name="q" type="search" placeholder="Whey, MuscleTech, vanille…" autocomplete="off"></label>
    <div id="search-results" class="search-results" aria-live="polite"></div>
  </form>
</dialog>
<div class="sr-only" id="announce" aria-live="polite"></div>`;

function card(p, index) {
  const category = groups[p.group];
  const url = productUrl(p);
  const colorOptions = p.id === 'nouveau-shaker-shake-it-now';
  return `<article class="product-card" data-product-card data-id="${p.id}" style="--delay:${index % 3 * 75}ms;--accent:${category.color}">
    <div class="card-media">
      <a href="${url}" aria-label="Voir ${escape(p.name)}">
        <img src="${imageUrl(p, true)}" width="360" height="360" alt="${escape(p.name)}" loading="lazy" decoding="async">
      </a>
    </div>
    <div class="card-body">
      <div class="card-topline"><span class="card-type">${escape(p.type)}</span>${p.price !== null && !p.inStock ? '<span class="card-stock">Rupture</span>' : ''}</div>
      <p class="card-brand">${escape(p.brand)}</p>
      <h3><a href="${url}">${escape(p.name)}</a></h3>
      ${p.flavors.length > 1 ? `<p class="card-flavors">${p.flavors.length} ${colorOptions ? 'couleurs' : 'saveurs'}</p>` : ''}
      <p class="card-meta"><strong>${productPrice(p.price)}</strong>${p.size ? `<span>${escape(p.size)}</span>` : ''}</p>
      <a class="card-link" href="${url}">${p.flavors.length > 1 ? (colorOptions ? 'Choisir la couleur' : 'Choisir la saveur') : 'Voir le produit'} ${icon('plus',17)}</a>
    </div>
  </article>`;
}

function categoryCard([key, category]) {
  const products = collection.filter(p => p.group === key);
  if (!products.length) return '';
  const preview = featured.find(p => p.group === key) || products[0];
  return `<a class="category-card" href="${categoryUrl(key)}" style="--category-accent:${category.color}">
    <div><strong>${escape(category.name)}</strong><small>${products.length} produit${products.length === 1 ? '' : 's'}</small></div>
    <img src="${imageUrl(preview, true)}" alt="" width="360" height="360" loading="lazy" decoding="async">
  </a>`;
}

const home = () => `
<section class="hero" aria-labelledby="hero-title">
  <div class="hero-media" aria-hidden="true">
    <img class="hero-slide is-current" src="/assets/hero-products-1.jpg" alt="" fetchpriority="high">
    <img class="hero-slide" src="/assets/hero-products-2.jpg" alt="" loading="eager">
  </div>
  <div class="hero-grid" aria-hidden="true"></div>
  <div class="hero-wash" aria-hidden="true"></div>
  <div class="shell hero-inner">
      <div class="hero-copy" data-hero-copy="0">
      <p class="eyebrow hero-eyebrow"><span></span>${escape(settings.eyebrow)}</p>
      <h1 id="hero-title">${escape(settings.headline)}<br><em>${escape(settings.headlineAccent)}</em></h1>
      <p class="hero-text">${escape(settings.heroText)}</p>
      <a class="button primary" href="/boutique/">Voir la boutique</a>
    </div>
      <div class="hero-copy" data-hero-copy="1" hidden>
        <p class="eyebrow hero-eyebrow"><span></span> Compléments & accessoires</p>
        <h2>Ta routine<br><em>nutrition.</em></h2>
        <p class="hero-text">Vitamines, compléments et accessoires pour accompagner tes entraînements.</p>
        <a class="button primary" href="/boutique/">Voir la boutique</a>
      </div>
      <div class="hero-controls" aria-label="Diaporama" hidden>
        <button type="button" data-hero-step="-1" aria-label="Image précédente">‹</button>
        <button type="button" data-hero-index="0" aria-label="Image 1" aria-current="true"></button>
        <button type="button" data-hero-index="1" aria-label="Image 2" aria-current="false"></button>
        <button type="button" data-hero-step="1" aria-label="Image suivante">›</button>
        <button type="button" data-hero-pause aria-label="Mettre le diaporama en pause">Ⅱ</button>
      </div>
  </div>
</section>
<div class="service-band">
  <div class="shell services">
    <span>${icon('flask',21)} <b>${collection.length} produits à découvrir</b></span>
    <span>${icon('sliders',21)} <b>${new Set(collection.map(p => p.brand)).size} marques</b></span>
    <span>${icon('pin',21)} <b>Prix affichés en dirhams</b></span>
  </div>
</div>
<section class="shell categories-home" id="categories" aria-labelledby="categories-title">
  <div class="section-header"><h2 id="categories-title">PAR <em>CATÉGORIE.</em></h2><a class="text-link" href="/boutique/">Voir tout le catalogue</a></div>
  <div class="category-grid">${Object.entries(groups).map(categoryCard).join('')}</div>
</section>
${featured.length ? `<section class="shell collection featured" id="collection" aria-labelledby="collection-title">
  <div class="section-header"><h2 id="collection-title">À <em>DÉCOUVRIR.</em></h2><a class="text-link" href="/boutique/">Tous les produits</a></div>
  <div class="product-grid">${featured.map(card).join('')}</div>
</section>` : ''}
<section class="guide" id="guide" aria-labelledby="guide-title">
  <div class="shell guide-inner">
    <div class="guide-copy">
      <p class="eyebrow"><span></span>GUIDE D’ACHAT</p>
      <h2 id="guide-title">TROUVE<br><em>TA GAMME.</em></h2>
      <div class="guide-options">${['proteines','gainers','creatine'].map(key => `<a href="${categoryUrl(key)}"><span>${escape(groups[key].short)}</span><strong>${escape(groups[key].name)}${icon('plus',17)}</strong></a>`).join('')}</div>
    </div>
  </div>
</section>`;

function categoryNav(active) {
  const all = [['all', {name: 'Tout le catalogue'}], ...Object.entries(groups)];
  return `<nav class="category-nav" aria-label="Catégories">${all.map(([key, category]) =>
    `<a href="${key === 'all' ? '/boutique/' : categoryUrl(key)}"${key === active ? ' aria-current="page"' : ''}>${escape(category.name)}</a>`
  ).join('')}</nav>`;
}

function catalog(category = 'all') {
  const selected = groups[category];
  const items = collection.filter(p => !selected || p.group === category);
  const brands = [...new Set(items.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'fr'));
  return `<div class="catalog-page" data-catalog data-category="${category}">
    <div class="catalog-hero"><div class="shell">
      <nav class="breadcrumbs" aria-label="Fil d’Ariane"><a href="/">Accueil</a>${icon('chevron',14)}${selected ? `<a href="/boutique/">Boutique</a>${icon('chevron',14)}<span aria-current="page">${escape(selected.name)}</span>` : '<span aria-current="page">Boutique</span>'}</nav>
      <h1>${selected ? escape(selected.name) : 'LA BOUTIQUE.'}</h1>
      <p>${selected ? escape(selected.text) : 'Explore les produits par catégorie, marque ou format.'}</p>
    </div></div>
    <section class="shell catalog-results" aria-label="Produits">
      ${categoryNav(category)}
      <div class="catalog-controls" hidden>
        <label class="catalog-search">${icon('search',20)}<span class="sr-only">Rechercher dans le catalogue</span><input type="search" id="catalog-query" placeholder="Produit, marque ou saveur…" autocomplete="off"></label>
        <label class="catalog-select"><span class="sr-only">Marque</span><select id="catalog-brand"><option value="">Toutes les marques</option>${brands.map(brand => `<option>${escape(brand)}</option>`).join('')}</select></label>
        <label class="catalog-select"><span class="sr-only">Trier les produits</span><select id="catalog-sort">
          <option value="">Sélection</option><option value="ascending">Prix croissant</option><option value="descending">Prix décroissant</option><option value="name">Nom A–Z</option>
        </select></label>
      </div>
      <p id="catalog-count" class="catalog-count" aria-live="polite">${items.length} produits</p>
      <div class="product-grid catalog-grid">${items.map(card).join('')}</div>
      <div class="catalog-empty" hidden><p>Aucun produit ne correspond à ta recherche.</p><button class="button secondary" type="button" data-reset-catalog>Réinitialiser les filtres</button></div>
      <nav class="catalog-pages" aria-label="Pages du catalogue" hidden></nav>
    </section>
  </div>`;
}

function product(raw) {
  const p = Object.fromEntries(Object.entries(raw).map(([key, val]) => [key, typeof val === 'string' ? escape(val) : val]));
  const category = groups[p.group];
  const colorOptions = p.id === 'nouveau-shaker-shake-it-now';
  const selected = p.variants.find(v => v.stock > 0) || p.variants[0];
  const available = Boolean(p.price !== null && selected?.stock && settings.open);
  const display = {...p, image: selected?.image || raw.image};
  const other = collection.filter(item => item.id !== p.id && item.group === p.group)
    .concat(featured.filter(item => item.id !== p.id && item.group !== p.group)).slice(0, 3);
  return `
<div class="shell product-page" data-product="${p.id}">
  <nav class="breadcrumbs" aria-label="Fil d’Ariane"><a href="/">Accueil</a>${icon('chevron',14)}<a href="/boutique/">Boutique</a>${icon('chevron',14)}<a href="${categoryUrl(p.group)}">${escape(category.name)}</a>${icon('chevron',14)}<span aria-current="page">${p.name}</span></nav>
  <div class="product-layout">
    <section class="gallery" aria-label="Photos du produit">
      <button type="button" class="product-photo" data-open="photo" aria-label="Agrandir la photo de ${p.name}">
        <img src="${imageUrl(display)}" width="600" height="600" alt="${p.name} · ${p.brand}" fetchpriority="high">
        <span class="gallery-zoom">${icon('search')}</span>
      </button>
      <div class="gallery-thumbs" aria-label="Choisir un cadrage">
        <button type="button" aria-pressed="true" data-view="full"><img src="${imageUrl(display,true)}" width="64" height="64" alt=""><span>Vue de face</span></button>
        <button type="button" aria-pressed="false" data-view="label"><span class="thumb-closeup"><img src="${imageUrl(display,true)}" width="64" height="64" alt=""></span><span>Aperçu rapproché</span></button>
      </div>
    </section>
    <section class="product-info" aria-labelledby="product-title">
      <p class="eyebrow product-eyebrow"><span></span>${p.brand}</p>
      <h1 id="product-title">${p.name}</h1>
      <p class="detail-price">${productPrice(p.price)}${p.size ? ` <span>/ ${p.size}</span>` : ''}</p>
      <p class="stock-state" id="product-stock" data-available="${available}">${p.price === null ? 'Commande indisponible' : !settings.open ? 'Commandes momentanément suspendues' : selected?.stock ? 'En stock' : 'Rupture de stock'}</p>
      <dl class="product-facts"><div><dt>Marque</dt><dd>${p.brand}</dd></div><div><dt>Type</dt><dd>${p.type}</dd></div>${p.size ? `<div><dt>Format</dt><dd>${p.size}</dd></div>` : ''}</dl>
      <form class="purchase" id="purchase-form">
        ${p.variants.length > 1 ? `<fieldset>
          <legend>${colorOptions ? 'Choisir une couleur' : 'Choisir une saveur'}</legend>
          <div class="flavors flavor-options">${p.variants.map(v => `<label class="flavor-option"><input type="radio" name="variant" value="${escape(v.id)}" ${v.id === selected.id ? 'checked' : ''}><span><img src="${escape(imageUrl({image:v.image || raw.image},true))}" alt="" width="96" height="96" loading="lazy"><b>${escape(v.label || 'Standard')}</b>${v.stock ? '' : '<small>Rupture</small>'}</span></label>`).join('')}</div>
        </fieldset>` : selected ? `${selected.label ? `<p class="fixed-flavor"><strong>${colorOptions ? 'Couleur' : 'Saveur'}</strong> ${escape(selected.label)}</p>` : ''}<input type="hidden" name="variant" value="${selected.id}">` : ''}
        <div class="purchase-actions">
          <div class="quantity" aria-label="Quantité">
            <button type="button" data-purchase-step="-1" aria-label="Réduire la quantité">${icon('minus',16)}</button>
            <output id="purchase-quantity" aria-live="polite">1</output>
            <button type="button" data-purchase-step="1" aria-label="Augmenter la quantité">${icon('plus',16)}</button>
          </div>
          <button class="button primary purchase-button" type="submit" ${available ? '' : 'disabled'}>${icon('bag',20)} Commander maintenant</button>
        </div>
      </form>
      <div class="promo-inline"><span aria-hidden="true">✦</span><div><strong>Un accessoire offert</strong><p>Pour toute commande, un accessoire surprise vous est offert selon disponibilité.</p></div></div>
      <div class="direct-payment-note">${settings.shipping===0 ? `<span><strong>Livraison gratuite</strong></span>` : ''}</div>
      <div class="direct-payment-note">${icon('check',18)}<span><strong>Paiement à la livraison</strong><small>Payez en espèces à la réception de votre colis.</small></span></div>
      <div class="product-details">
        <details open><summary>Détails du produit ${icon('plus',18)}</summary><p class="preserve-lines">${p.description || `${p.name} · ${p.brand}${p.size ? ` · ${p.size}` : ''}.`}</p>${p.group !== 'accessoires' ? '<p>Photo retouchée à titre illustratif. Pour la composition et les allergènes, consulte l’étiquette physique du produit.</p>' : ''}</details>
        <details><summary>Livraison ${icon('plus',18)}</summary><p>${escape(settings.delivery)} <a class="text-link" href="/livraison/">Voir les frais de livraison</a>.</p></details>
      </div>
    </section>
  </div>
  <section class="related" aria-labelledby="related-title"><div class="section-header"><h2 id="related-title">DANS LA <em>GAMME.</em></h2><a class="text-link" href="${categoryUrl(p.group)}">Voir la catégorie</a></div><div class="product-grid">${other.map(card).join('')}</div></section>
</div>
<dialog class="dialog direct-order-dialog" id="direct-order-dialog" aria-labelledby="direct-order-title">
  <div class="dialog-head direct-order-head"><div><h2 id="direct-order-title">Votre commande</h2><p>Paiement à la livraison</p></div><button class="icon-button" type="button" data-close aria-label="Fermer la commande">${icon('close')}</button></div>
  <div id="direct-order-content" class="direct-order-content"></div>
</dialog>
<dialog id="photo-dialog" class="dialog photo-dialog" aria-label="Photo agrandie de ${p.name}">
  <button class="icon-button" data-close aria-label="Fermer la photo">${icon('close')}</button>
  <img src="${imageUrl(display)}" width="600" height="600" alt="${p.name} · ${p.brand}" loading="lazy">
</dialog>`;
}

function render(title, description, content, page) {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escape(description)}">
  <meta name="theme-color" content="#090d16">
  <link rel="canonical" href="${escape(origin + route)}">
  <link rel="icon" href="/assets/icon.png" type="image/png">
  <link rel="stylesheet" href="/style.css?v=16">
  <link rel="stylesheet" href="/assets/hero-slides.css?v=1">
  <link rel="stylesheet" href="/assets/header-logo.css?v=1">
  <title>${escape(title)}</title>
  <script defer src="/catalog.js"></script>
  <script defer src="/app.js?v=15"></script>
  <script defer src="/assets/promo.js?v=1"></script>
</head>
<body data-page="${page}">${header}
<dialog class="promo-dialog" id="promo-dialog" aria-labelledby="promo-title">
  <div class="promo-modal-content">
    <button type="button" class="promo-close" data-promo-close aria-label="Fermer">×</button>
    <p class="promo-eyebrow">OFFRE AFIT NUTRITION</p>
    <h2 id="promo-title">Votre accessoire est offert !</h2>
    <p>Choisissez votre produit et recevez un accessoire surprise offert par AFIT Nutrition.</p>
    <div class="promo-example" aria-label="Exemple : une protéine et un accessoire offert parmi les accessoires présentés">
      <div class="promo-example-product"><img src="/assets/new-catalog/30.webp" alt="Exemple de protéine Whey Concentrate"></div>
      <span class="promo-example-plus" aria-hidden="true">+</span>
      <div class="promo-example-gift"><img src="/assets/promo-gift-examples.webp" alt="Exemples d’accessoires offerts : shaker, corde à sauter ou bandes de poignet"><span>1 OFFERT</span></div>
    </div>
    <a class="button primary" href="/boutique/?type=produits">J’en profite</a><small>Exemples en photo. Un accessoire offert par commande, choisi par AFIT selon disponibilité.</small>
  </div>
</dialog><main id="main">${content}</main>${footer}</body>
</html>
`;
}


if (route === '/') return render('AFIT Nutrition | Boutique de nutrition sportive', settings.heroText, home(), 'home');
if (route === '/boutique/') return render('Boutique | AFIT Nutrition', 'Explore le catalogue de nutrition sportive.', catalog(), 'catalog');
const categoryId = route.match(/^\/categories\/([a-z0-9-]+)\/$/)?.[1];
if (categoryId && Object.hasOwn(groups,categoryId)) {
  return render(`${groups[categoryId].name} | AFIT Nutrition`, groups[categoryId].text, catalog(categoryId), 'catalog');
}
const productId = route.match(/^\/produits\/([a-z0-9-]+)\/$/)?.[1];
const item = productId && collection.find(p => p.id === productId);
if (item) return render(`${item.name} | AFIT Nutrition`, item.description || `${item.name} par ${item.brand}`, product(item), 'product');
if (route === '/livraison/') {
  const contact = [settings.phone && `<a class="text-link" href="tel:${escape(settings.phone.replace(/[^+\d]/g,''))}">${escape(settings.phone)}</a>`, settings.contact && `<a class="text-link" href="mailto:${escape(settings.contact)}">${escape(settings.contact)}</a>`].filter(Boolean);
  return render('Livraison | AFIT Nutrition', settings.delivery, `<section class="shell info-page"><h1>Livraison et paiement</h1><p class="preserve-lines">${escape(settings.delivery)}</p><p>${settings.shipping===0?'Livraison gratuite.':`Frais de livraison standard : ${money(settings.shipping/100)}.`}${settings.freeShipping ? ` Livraison offerte dès ${money(settings.freeShipping/100)}.` : ''}</p><p>Paiement en espèces à la livraison. Le total est affiché avant validation.</p>${contact.length ? `<p>Contact boutique · ${contact.join(' · ')}</p>` : ''}</section>`, 'info');
}
if (route === '/confidentialite/') {
  return render('Confidentialité | AFIT Nutrition', 'Informations sur les données de commande.', '<section class="shell info-page"><h1>Confidentialité</h1><p>La boutique utilise le nom, le numéro de téléphone, la ville et l’adresse saisis lors de la commande pour la traiter et organiser sa livraison. Le numéro de commande s’affiche après validation.</p><p>Le panier reste enregistré dans ton navigateur. Les données de commande sont accessibles depuis l’espace de gestion réservé à AFIT Nutrition.</p></section>', 'info');
}
return null;
}
