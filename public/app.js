'use strict';

const products = window.AF_CATALOG;
const categories = window.AF_CATEGORIES;
const settings = window.AF_SETTINGS;
const escape = input => String(input).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const imageUrl = (url, small = false) => small && url.startsWith('/assets/products/') ? url.replace(/\.webp$/, '-small.webp') : url;
const findProduct = id => products.find(product => product.id === id);

const money = number => `<data class="price" value="${Number(number)}">${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(number)} DH</data>`;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const icons = (name, size = 22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><use href="/assets/icons.svg#${name}"></use></svg>`;

function setupHero() {
  const hero = document.querySelector('.hero');
  const controls = hero?.querySelector('.hero-controls');
  if (!controls) return;
  const slides = [...hero.querySelectorAll('.hero-slide')];
  const copies = [...hero.querySelectorAll('[data-hero-copy]')];
  const dots = [...controls.querySelectorAll('[data-hero-index]')];
  const pause = controls.querySelector('[data-hero-pause]');
  let index = 0, paused = motion.matches, timer, visible = true;
  function show(next) {
    index = (next + slides.length) % slides.length;
    hero.dataset.slide = String(index);
    slides.forEach((slide,i) => slide.classList.toggle('is-current', i === index));
    copies.forEach((copy,i) => { copy.hidden = i !== index; });
    dots.forEach((dot,i) => dot.setAttribute('aria-current', String(i === index)));
  }
  function schedule() {
    clearInterval(timer);
    if (!paused && visible && !document.hidden) timer = setInterval(() => show(index + 1), 8000);
    pause.textContent = paused ? '▶' : 'Ⅱ';
    pause.setAttribute('aria-label', paused ? 'Lancer le diaporama' : 'Mettre le diaporama en pause');
  }
  controls.hidden = false;
  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-hero-pause')) paused = !paused;
    else if (button.hasAttribute('data-hero-index')) show(Number(button.dataset.heroIndex));
    else show(index + Number(button.dataset.heroStep));
    schedule();
  });
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', () => { paused = motion.matches; schedule(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(hero);
  }
  show(0);
  schedule();
}

const cards = Array.from(document.querySelectorAll('[data-product-card]'));
const visibleCards = new Set();
let animationFrame = 0;
function animateCards() {
  animationFrame = 0;
  for (const card of visibleCards) {
    if (motion.matches || card.hidden) {
      card.style.removeProperty('--drift');
      continue;
    }
    const rect = card.getBoundingClientRect();
    const centerOffset = (rect.top + rect.height / 2 - innerHeight / 2) / innerHeight;
    const drift = Math.min(8, Math.max(-8, centerOffset * 16));
    card.style.setProperty('--drift', `${drift.toFixed(1)}px`);
  }
}

function scheduleCards() {
  if (!animationFrame) animationFrame = requestAnimationFrame(animateCards);
}

if ('IntersectionObserver' in window && cards.length) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visibleCards.add(target);
        if (!motion.matches && target.getBoundingClientRect().top > innerHeight * .48) {
          target.classList.add('reveal');
        }
      } else {
        visibleCards.delete(target);
      }
    }
    scheduleCards();
  }, { threshold: .12 });
  cards.forEach(card => observer.observe(card));
  window.addEventListener('scroll', scheduleCards, { passive: true });
  window.addEventListener('resize', scheduleCards);
  motion.addEventListener('change', scheduleCards);
}

function setupCatalog() {
  const catalog = document.querySelector('[data-catalog]');
  if (!catalog) return;

  const controls = catalog.querySelector('.catalog-controls');
  const query = catalog.querySelector('#catalog-query');
  const brand = catalog.querySelector('#catalog-brand');
  const sort = catalog.querySelector('#catalog-sort');
  const results = catalog.querySelector('.catalog-grid');
  const count = catalog.querySelector('#catalog-count');
  const empty = catalog.querySelector('.catalog-empty');
  const pagination = catalog.querySelector('.catalog-pages');
  const entries = cards.map(card => ({ card, product: findProduct(card.dataset.id) }));
  const pageSize = 12;
  let page = 1;
  let productsOnly = false;

  function setFromURL() {
    const params = new URLSearchParams(location.search);
    productsOnly = params.get('type') === 'produits';
    query.value = (params.get('q') || '').slice(0, 160);
    brand.value = params.get('marque') || '';
    sort.value = params.get('tri') || '';
    page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
  }

  function renderCatalog(updateURL = true) {
    const matching = entries.filter(({ product }) => (!productsOnly || product.group !== 'accessoires') && (!brand.value || product.brand === brand.value)
      && matchesSearch(product, query.value));
    const compare = {
      ascending: (a, b) => (a.product.price ?? Infinity) - (b.product.price ?? Infinity),
      descending: (a, b) => (b.product.price ?? -Infinity) - (a.product.price ?? -Infinity),
      name: (a, b) => a.product.name.localeCompare(b.product.name, 'fr')
    }[sort.value];
    if (compare) matching.sort(compare);
    const pages = Math.max(1, Math.ceil(matching.length / pageSize));
    page = Math.min(page, pages);
    for (const { card } of entries) card.hidden = true;
    for (const { card } of matching.slice((page - 1) * pageSize, page * pageSize)) {
      card.hidden = false;
      results.append(card);
    }
    count.textContent = `${matching.length} produit${matching.length === 1 ? '' : 's'}`;
    empty.hidden = matching.length > 0;
    pagination.hidden = pages === 1;
    pagination.innerHTML = Array.from({ length: pages }, (_, i) => {
      const value = i + 1;
      return `<button type="button" data-page-number="${value}" ${value === page ? 'aria-current="page"' : ''} aria-label="Page ${value}">${value}</button>`;
    }).join('');

    if (updateURL) {
      const params = new URLSearchParams();
      if (productsOnly) params.set('type','produits');
      if (query.value.trim()) params.set('q', query.value.trim());
      if (brand.value) params.set('marque', brand.value);
      if (sort.value) params.set('tri', sort.value);
      if (page > 1) params.set('page', String(page));
      const search = params.toString();
      history.replaceState(null, '', location.pathname + (search ? `?${search}` : ''));
    }
    scheduleCards();
  }

  function resetPage() {
    page = 1;
    renderCatalog();
  }

  query.addEventListener('input', resetPage);
  brand.addEventListener('change', resetPage);
  sort.addEventListener('change', resetPage);
  empty.querySelector('[data-reset-catalog]').addEventListener('click', () => {
    query.value = brand.value = sort.value = '';
    resetPage();
    query.focus();
  });
  pagination.addEventListener('click', event => {
    const button = event.target.closest('[data-page-number]');
    if (!button) return;
    page = Number(button.dataset.pageNumber);
    renderCatalog();
    pagination.querySelector('[aria-current]')?.focus({ preventScroll: true });
    controls.scrollIntoView({ block: 'start' });
  });

  setFromURL();
  controls.hidden = false;
  renderCatalog(false);
}

function setNavigation() {
  const page = document.body.dataset.page;
  const active = page === 'product' || page === 'catalog' ? 'shop'
    : ({ '#categories': 'categories', '#guide': 'guide', '#collection': 'categories' }[location.hash] || 'home');
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === active) link.setAttribute('aria-current', active === 'home' ? 'page' : 'location');
    else link.removeAttribute('aria-current');
  }
}

const mobileToggle = document.querySelector('.menu-button');
const mobileNav = document.querySelector('#mobile-nav');
function setMobileMenu(open) {
  mobileNav.hidden = !open;
  mobileToggle.setAttribute('aria-expanded', String(open));
}
mobileToggle.addEventListener('click', () => setMobileMenu(mobileNav.hidden));
mobileNav.addEventListener('click', event => {
  if (event.target.closest('a')) setMobileMenu(false);
});
window.addEventListener('hashchange', setNavigation);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !mobileNav.hidden) {
    setMobileMenu(false);
    mobileToggle.focus();
  }
});

const cartKey = 'afit-cart';
const variantFor = item => findProduct(item.id)?.variants.find(v => v.id === item.variant);
let isOrdering = false;
let intent;
const maxQuantity = 99;
function readCart() {
  try {
    const data = JSON.parse(localStorage.getItem(cartKey) || '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(entry => entry && variantFor(entry) && findProduct(entry.id).price !== null && Number.isInteger(entry.quantity)
      && entry.quantity > 0 && entry.quantity <= maxQuantity);
  } catch {
    return [];
  }
}

let cart = readCart();
let cartMode = 'cart';
let orderSummary = null;
const cartDialog = document.querySelector('#cart-dialog');
const cartContent = document.querySelector('#cart-content');
const searchDialog = document.querySelector('#search-dialog');
const searchInput = document.querySelector('#search-input');
const searchResults = document.querySelector('#search-results');
const announce = document.querySelector('#announce');

function notify(message) {
  announce.textContent = message;
}

function totals(items = cart) {
  const cents = items.reduce((total, item) => total + item.quantity * Math.round(findProduct(item.id).price * 100), 0);
  const shipping = !cents || (settings.freeShipping > 0 && cents >= settings.freeShipping) ? 0 : settings.shipping;
  return { subtotal: cents / 100, shipping: shipping / 100, total: (cents + shipping) / 100, cents: cents + shipping };
}

function cartReady() {
  return settings.open && cart.length <= 30 && cart.every(item => variantFor(item).stock >= item.quantity);
}

function totalsMarkup({ subtotal, shipping, total }) {
  return `<dl class="totals">
    <div><dt>Sous-total</dt><dd>${money(subtotal)}</dd></div>
    <div><dt>Livraison</dt><dd>${shipping ? money(shipping) : '<span class="shipping-free">Gratuite</span>'}</dd></div>
    <div class="total"><dt>Total</dt><dd>${money(total)}</dd></div>
  </dl>`;
}

function renderCart() {
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  document.querySelector('[data-cart-total]').textContent = String(count);
  document.querySelector('.bag-button').setAttribute('aria-label', `Panier, ${count} article${count === 1 ? '' : 's'}`);
  if (cartMode === 'confirmed' && orderSummary) {
    cartContent.innerHTML = `<div class="cart-empty" tabindex="-1" data-cart-status>${icons('check',38)}
      <strong>Commande enregistrée</strong><p>Référence <b>${escape(orderSummary.id)}</b></p><p>${money(orderSummary.total)} à régler à la livraison.</p>
      <a class="button primary" href="/boutique/" data-continue>Continuer mes achats</a>
    </div>`;
    return;
  }
  if (!count) {
    cartContent.innerHTML = `<div class="cart-empty" tabindex="-1" data-cart-status>${icons('bag',39)}
      <strong>Ton panier est vide</strong><a class="button primary" href="/boutique/" data-continue>Voir la boutique</a>
    </div>`;
    return;
  }
  if (cartMode === 'checkout') {
    cartContent.innerHTML = `<form class="checkout" id="checkout-form" data-cart-status>
      <h3>Informations de livraison</h3>
      <p>Paiement en espèces à la livraison.</p>
      <div class="checkout-fields">
        <label>Nom complet<input name="name" required minlength="2" maxlength="90" autocomplete="name"></label>
        <label>Téléphone<input name="phone" type="tel" required maxlength="25" placeholder="06 00 00 00 00" autocomplete="tel"></label>
        <label>Ville<input name="city" required minlength="2" maxlength="80" autocomplete="address-level2"></label>
        <label>Adresse<textarea name="address" required minlength="5" maxlength="260" rows="2" autocomplete="street-address"></textarea></label>
      </div>
      ${totalsMarkup(totals())}
      <p class="checkout-privacy">Les coordonnées servent à traiter la commande. <a class="text-link" href="/confidentialite/" target="_blank" rel="noopener">Confidentialité</a></p>
      <p role="alert" class="checkout-error" hidden></p>
      <button class="button primary" type="submit">Confirmer la commande</button>
      <button class="button secondary" type="button" data-action="cart">Revenir au panier</button>
    </form>`;
    return;
  }
  cartContent.innerHTML = `<ul class="cart-list">${cart.map((item, index) => {
    const product = findProduct(item.id);
    const variant = variantFor(item);
    return `<li class="cart-line">
      <a href="/produits/${product.id}/" aria-label="Voir ${escape(product.name)}"><img src="${imageUrl(variant.image || product.image, true)}" alt="" width="73" height="73"></a>
      <div>
        <h3><a href="/produits/${product.id}/">${escape(product.name)}</a></h3>
        <p>${[variant.label, product.size].filter(Boolean).map(escape).join(' · ')}</p>
        ${variant.stock < item.quantity ? '<p class="checkout-error">Quantité indisponible</p>' : ''}
        <div class="cart-line-controls">
          <div class="quantity">
            <button type="button" data-index="${index}" data-step="-1" aria-label="Réduire : ${escape([product.name, variant.label].filter(Boolean).join(', '))}" ${item.quantity === 1 ? 'disabled' : ''}>${icons('minus',15)}</button>
            <span class="quantity-value">${item.quantity}</span>
            <button type="button" data-index="${index}" data-step="1" aria-label="Augmenter : ${escape([product.name, variant.label].filter(Boolean).join(', '))}" ${item.quantity >= Math.min(maxQuantity, variant.stock) ? 'disabled' : ''}>${icons('plus',15)}</button>
          </div>
          <strong>${money(item.quantity * product.price)}</strong>
        </div>
        <button class="remove-line" type="button" data-index="${index}" data-remove aria-label="Retirer ${escape([product.name, variant.label].filter(Boolean).join(', '))}">Retirer</button>
      </div>
    </li>`;
  }).join('')}</ul><div class="cart-summary">${totalsMarkup(totals())}
    ${!settings.open ? '<p class="checkout-error">Les commandes sont suspendues.</p>' : !cartReady() ? '<p class="checkout-error">Vérifie les quantités disponibles dans ton panier.</p>' : ''}
    <button class="button primary" type="button" data-action="checkout" ${cartReady() ? '' : 'disabled'}>Passer commande</button></div>`;

}

function saveCart() {
  try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch {}
  renderCart();
}

window.addEventListener('storage', event => {
  if (isOrdering || (event.key !== cartKey && event.key !== null)) return;
  cart = readCart();
  renderCart();
});

cartContent.addEventListener('click', event => {
  const link = event.target.closest('[data-continue]');
  if (link) {
    cartDialog.close();
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  const { index, step, action } = button.dataset;
  if (isOrdering) return;
  if (action) {
    if (action === 'checkout' && !cartReady()) return;
    cartMode = action;
    renderCart();
    (cartContent.querySelector('input') || cartContent.querySelector('button'))?.focus();
  } else if (index !== undefined && cart[index]) {
    if (step) {
      cart[index].quantity += Number(step);
      saveCart();
      const next = cartContent.querySelector(`[data-index="${index}"][data-step="${step}"]`);
      const alternative = cartContent.querySelector(`[data-index="${index}"][data-step]:not(:disabled)`);
      (next?.disabled ? alternative : next)?.focus();
    } else {
      cart.splice(Number(index), 1);
      saveCart();
      (cartContent.querySelector('button') || cartContent.querySelector('[data-cart-status]'))?.focus();
    }
  }
});

cartContent.addEventListener('submit', async event => {
  if (event.target.id !== 'checkout-form') return;
  event.preventDefault();
  if (isOrdering || !cartReady()) return;
  const form = event.target;
  const payload = {
    ...Object.fromEntries(new FormData(form)),
    items: cart.map(item => ({variant:item.variant, quantity:item.quantity})),
    total: totals().cents
  };
  const snapshot = JSON.stringify(payload);
  if (intent?.snapshot !== snapshot) intent = { snapshot, id: crypto.randomUUID() };
  const submit = form.querySelector('button[type=submit]');
  const error = form.querySelector('[role=alert]');
  const back = form.querySelector('[data-action=cart]');
  error.hidden = true;
  isOrdering = submit.disabled = back.disabled = true;
  submit.textContent = 'Envoi…';
  try {
    const response = await fetch('/api/orders', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,idempotency:intent.id})});
    const receipt = await response.json();
    if (!response.ok) throw new Error(receipt.error || 'La commande n’a pas pu être enregistrée.');
    orderSummary = receipt;
    intent = null;
    cart = [];
    cartMode = 'confirmed';
    saveCart();
    cartContent.querySelector('[data-cart-status]')?.focus();
  } catch (problem) {
    error.textContent = problem instanceof TypeError ? 'Connexion interrompue. Réessaie avec les mêmes informations.' : problem.message;
    error.hidden = false;
  } finally {
    isOrdering = submit.disabled = back.disabled = false;
    submit.textContent = 'Confirmer la commande';
  }
});

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function matchesSearch(product, query) {
  const fields = normalize([product.name, product.brand, product.type, categories[product.group].name, ...product.flavors].join(' '));
  return normalize(query.trim()).split(/\s+/).every(term => fields.includes(term));
}

function renderSearch() {
  const query = searchInput.value.trim();
  const results = products.filter(product => matchesSearch(product, query));
  const more = results.length > 6
    ? '<button class="button secondary search-more" type="submit">Tous les résultats</button>'
    : '';
  searchResults.innerHTML = results.length
    ? results.slice(0, 6).map(product => `<a href="/produits/${product.id}/">
      <img src="${imageUrl(product.image, true)}" width="46" height="46" alt="">
      <span><strong>${escape(product.name)}</strong><small>${escape(product.brand)} · ${product.price === null ? 'Prix à venir' : money(product.price)}</small></span>
    </a>`).join('') + more
    : '<p>Aucun produit trouvé. Essaie un nom, une marque ou une saveur.</p>';
}

searchInput.addEventListener('input', renderSearch);

document.addEventListener('click', event => {
  const button = event.target.closest('[data-open], [data-close]');
  if (!button) return;
  if (button.hasAttribute('data-close')) {
    const dialog = button.closest('dialog');
    if (!(isOrdering && dialog === cartDialog) && !(directOrdering && dialog === directDialog)) dialog?.close();
  } else if (button.dataset.open === 'cart') {
    cartMode = 'cart';
    renderCart();
    cartDialog.showModal();
  } else if (button.dataset.open === 'search') {
    searchInput.value = '';
    renderSearch();
    searchDialog.showModal();
    searchInput.focus();
  } else {
    document.querySelector('#photo-dialog')?.showModal();
  }
});

cartDialog.addEventListener('cancel', event => { if (isOrdering) event.preventDefault(); });
for (const dialog of document.querySelectorAll('dialog')) {
  let pointerStartedOutside = false;
  const outside = event => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  dialog.addEventListener('pointerdown', event => { pointerStartedOutside = outside(event); });
  dialog.addEventListener('click', event => {
    if (pointerStartedOutside && outside(event) && !(isOrdering && dialog === cartDialog) && !(directOrdering && dialog === directDialog)) dialog.close();
    pointerStartedOutside = false;
  });
}

// Direct checkout is independent from any previously saved basket.
const directDialog = document.querySelector('#direct-order-dialog');
const directContent = document.querySelector('#direct-order-content');
let directState = null;
let directOrdering = false;
let directIntent = null;
let afterDirectOrder = null;
function updateDirectSummary() {
  if (!directState || !directContent) return;
  const { product, variant, quantity } = directState;
  directContent.querySelector('[data-direct-quantity]').textContent = quantity;
  directContent.querySelector('[data-direct-step="-1"]').disabled = quantity <= 1 || directOrdering;
  directContent.querySelector('[data-direct-step="1"]').disabled = quantity >= Math.min(maxQuantity,variant.stock) || directOrdering;
  directContent.querySelector('[data-direct-totals]').innerHTML = totalsMarkup(totals([{id:product.id,variant:variant.id,quantity}]));
}
function openDirectOrder(product, variant, quantity, onSuccess) {
  if (directOrdering || !directDialog || !variant?.stock || !settings.open || product.price === null) return;
  const key = product.id + '|' + variant.id;
  // Keep the idempotency key on a retry, including if the dialog was closed after a network error.
  if (directState && directState.key !== key) directIntent = null;
  directState = { product, variant, quantity:Math.min(maxQuantity, variant.stock, quantity), key };
  afterDirectOrder = onSuccess;
  directContent.innerHTML = `<form id="direct-order-form" class="direct-order-form">
    <div class="direct-product">
      <img src="${escape(variant.image || product.image)}" alt="" width="100" height="100">
      <div class="direct-product-info"><h3>${escape(product.name)}</h3>
        <p>${[variant.label,product.size].filter(Boolean).map(escape).join(' · ') || escape(product.brand)}</p>
        <strong>${money(product.price)} <small>/ unité</small></strong>
      </div>
      <div class="quantity direct-quantity" aria-label="Quantité à commander">
        <button type="button" data-direct-step="-1" aria-label="Réduire la quantité">${icons('minus',17)}</button>
        <output data-direct-quantity aria-live="polite">1</output>
        <button type="button" data-direct-step="1" aria-label="Augmenter la quantité">${icons('plus',17)}</button>
      </div>
    </div>
    <div class="direct-fields">
      <label>Nom complet<input name="name" required minlength="2" maxlength="90" autocomplete="name" placeholder="Votre nom et prénom"></label>
      <label>Numéro de téléphone<input name="phone" type="tel" inputmode="tel" required minlength="8" maxlength="25" autocomplete="tel" placeholder="06 00 00 00 00"></label>
      <label>Ville<input name="city" required minlength="2" maxlength="80" autocomplete="address-level2" placeholder="Votre ville"></label>
      <label>Adresse complète<textarea name="address" required minlength="5" maxlength="260" rows="2" autocomplete="street-address" placeholder="Rue, quartier, numéro, appartement…"></textarea></label>
    </div>
    <div class="direct-totals" data-direct-totals aria-live="polite"></div>
    <p class="direct-error checkout-error" role="alert" hidden></p>
    <button class="button primary direct-submit" type="submit">Commander maintenant</button>
    <p class="direct-footnote">Paiement en espèces à la réception. <a class="text-link" href="/confidentialite/" target="_blank" rel="noopener">Confidentialité</a></p>
  </form>`;
  updateDirectSummary();
  directDialog.showModal();
  directDialog.scrollTop = 0;
  // Keep the product summary visible and avoid opening the mobile keyboard on launch.
  directDialog.querySelector('[data-close]').focus({preventScroll:true});
}
directDialog?.addEventListener('cancel', event => { if (directOrdering) event.preventDefault(); });
directContent?.addEventListener('click', event => {
  const step = event.target.closest('[data-direct-step]')?.dataset.directStep;
  if (!step || !directState || directOrdering) return;
  directState.quantity = Math.max(1,Math.min(maxQuantity,directState.variant.stock,directState.quantity + Number(step)));
  updateDirectSummary();
});
directContent?.addEventListener('submit', async event => {
  if (event.target.id !== 'direct-order-form') return;
  event.preventDefault();
  if (directOrdering || !directState) return;
  const form = event.target;
  const {product, variant, quantity} = directState;
  const payload = {
    ...Object.fromEntries(new FormData(form)),
    items:[{variant:variant.id,quantity}],
    total:totals([{id:product.id,variant:variant.id,quantity}]).cents
  };
  const snapshot = JSON.stringify(payload);
  if (directIntent?.snapshot !== snapshot) directIntent = {snapshot,id:crypto.randomUUID()};
  const submit = form.querySelector('[type=submit]');
  const error = form.querySelector('[role=alert]');
  error.hidden = true;
  directOrdering = true;
  const controls = [...form.querySelectorAll('input, textarea, select, button'),directDialog.querySelector('[data-close]')];
  controls.forEach(control => {control.disabled=true;});
  submit.textContent = 'Enregistrement…';
  try {
    const response = await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,idempotency:directIntent.id})});
    const receipt = await response.json();
    if (!response.ok) throw new Error(receipt.error || 'La commande n’a pas pu être enregistrée.');
    directIntent = null;
    variant.stock = Math.max(0,variant.stock-quantity);
    afterDirectOrder?.();
    renderCart();
    directContent.innerHTML = `<div class="direct-confirmed" tabindex="-1" role="status">${icons('check',44)}
      <h3>Commande enregistrée !</h3><p>Merci pour votre commande. Nous vous contacterons pour confirmer la livraison.</p>
      <dl><div><dt>Référence</dt><dd><strong>${escape(receipt.id)}</strong></dd></div><div><dt>Total à la livraison</dt><dd>${money(receipt.total)}</dd></div></dl>
      <button class="button primary" type="button" data-close>Continuer mes achats</button></div>`;
    directContent.querySelector('.direct-confirmed').focus();
    notify('Commande enregistrée. Référence '+receipt.id);
    directState = null;
  } catch(problem) {
    error.textContent = problem instanceof TypeError ? 'Connexion interrompue. Réessayez avec les mêmes informations.' : problem.message;
    error.hidden = false;
  } finally {
    directOrdering = false;
    controls.forEach(control=>{control.disabled=false;});
    submit.textContent = 'Commander maintenant';
    if (directState) updateDirectSummary();
  }
});

const purchaseForm = document.querySelector('#purchase-form');
if (purchaseForm) {
  const productId = document.querySelector('[data-product]').dataset.product;
  const product = findProduct(productId);
  const quantityOutput = document.querySelector('#purchase-quantity');
  const photo = document.querySelector('.product-photo');
  const views = Array.from(document.querySelectorAll('[data-view]'));
  const modalImage = document.querySelector('#photo-dialog img');
  const galleryImage = photo.querySelector('img');
  let quantity = 1;
  const decrease = purchaseForm.querySelector('[data-purchase-step="-1"]');
  const increase = purchaseForm.querySelector('[data-purchase-step="1"]');
  const submit = purchaseForm.querySelector('[type=submit]');
  const stockState = document.querySelector('#product-stock');
  const selected = () => product.variants.find(v => v.id === new FormData(purchaseForm).get('variant'));
  function refresh() {
    const variant = selected();
    const limit = product.price === null ? 0 : Math.min(maxQuantity, variant?.stock || 0);
    quantity = Math.min(Math.max(1, limit), quantity);
    quantityOutput.value = quantity;
    decrease.disabled = quantity <= 1;
    increase.disabled = quantity >= limit || !settings.open;
    submit.disabled = !limit || !settings.open;
    stockState.dataset.available = String(Boolean(limit && settings.open));
    stockState.textContent = product.price === null ? 'Commande indisponible' : !settings.open ? 'Commandes momentanément suspendues' : limit ? 'En stock' : 'Rupture de stock';
    const url = variant?.image || product.image;
    galleryImage.src = modalImage.src = url;
    galleryImage.alt = modalImage.alt = [product.name,variant?.label || product.brand].filter(Boolean).join(' · ');
    for (const thumb of views) thumb.querySelector('img').src = imageUrl(url, true);
  }

  purchaseForm.addEventListener('click', event => {
    const step = event.target.closest('[data-purchase-step]')?.dataset.purchaseStep;
    if (!step) return;
    quantity = Math.max(1, quantity + Number(step));
    refresh();
  });

  purchaseForm.addEventListener('submit', event => {
    event.preventDefault();
    const variant = selected();
    if (product.price === null || !variant?.stock || !settings.open) return;
    openDirectOrder(product,variant,quantity, () => { quantity = 1; refresh(); });
  });

  purchaseForm.addEventListener('change', event => {
    if (event.target.name !== 'variant') return;
    quantity = 1;
    refresh();
  });
  refresh();
  for (const button of views) {
    button.addEventListener('click', () => {
      photo.classList.toggle('is-label', button.dataset.view === 'label');
      for (const choice of views) choice.setAttribute('aria-pressed', String(choice === button));
    });
  }
}

renderCart();
setNavigation();
setupCatalog();
setupHero();
