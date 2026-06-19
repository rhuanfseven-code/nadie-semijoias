// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Public Site Logic
//  assets/js/site.js · v2.0
// ═══════════════════════════════════════════════════════════════

import {
  getProducts, getSettings, getProduct, validateCoupon,
  trackProductView, trackProductOrder, subscribeSettings,
  esc, fmt
} from './db.js';

// ── State ──────────────────────────────────────────────────────
let products       = [];
let settings       = {};
let currentFilter  = 'Todas';
let currentProduct = null;
let deliveryOpt    = '';
let appliedCoupon  = null;

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  showLoading(true);
  try {
    // Load settings (live subscription)
    subscribeSettings(cfg => {
      settings = cfg;
      applySettings();
    });

    // Initial settings load
    settings = await getSettings();
    applySettings();

    // Load products
    products = await getProducts();
    renderAll();

    // Update hero stat
    const statEl = document.getElementById('stat-total');
    if (statEl) statEl.textContent = products.length + '+';

  } catch (err) {
    console.error('[site] init error:', err);
    toast('Erro ao carregar a loja. Recarregue a página.', 'error');
  } finally {
    showLoading(false);
  }

  // Nav scroll
  window.addEventListener('scroll', () => {
    document.getElementById('nav').classList.toggle('scrolled', scrollY > 40);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal('modal-detail');
      closeModal('modal-purchase');
    }
  });
});

// ── Settings Application ───────────────────────────────────────
function applySettings() {
  // Logo
  const logoUrl = settings.logoUrl || '';
  document.querySelectorAll('.logo-all').forEach(el => {
    el.src = logoUrl;
    el.style.display = logoUrl ? '' : 'none';
  });

  // Location
  const locEl = document.getElementById('hero-location-text');
  if (locEl) locEl.textContent = settings.location || '';

  // WhatsApp
  const wa = (settings.waNumber || '').replace(/\D/g, '');
  if (wa) {
    const display = formatPhone(wa);
    document.querySelectorAll('.wa-phone-display').forEach(el => el.textContent = display);
    document.querySelectorAll('a.wa-link').forEach(a => {
      const existing = a.href.split('?');
      a.href = `https://wa.me/${wa}${existing[1] ? '?' + existing[1] : ''}`;
    });
    const waFloat = document.getElementById('wa-float');
    if (waFloat) waFloat.onclick = () => window.open(`https://wa.me/${wa}`, '_blank');
  }

  // Hero text
  const heroTitle = document.getElementById('hero-title-text');
  if (heroTitle && settings.heroTitle) heroTitle.innerHTML = settings.heroTitle.replace('\n', '<br/>');
  const heroSub = document.getElementById('hero-sub-text');
  if (heroSub && settings.heroSubtitle) heroSub.textContent = settings.heroSubtitle;

  // Footer text
  const footerCopy = document.querySelector('.footer-copy');
  if (footerCopy && settings.footerText) footerCopy.textContent = settings.footerText;

  // Dynamic categories
  if (settings.categories?.length) {
    renderCategoryFilters(settings.categories);
    renderCategoryCards(settings.categories);
  }
}

// ── Navigation ─────────────────────────────────────────────────
window.showSection = function(s) {
  ['home', 'catalog', 'featured', 'about'].forEach(x => {
    const el = document.getElementById('section-' + x);
    if (!el) return;
    el.classList.toggle('hidden', x !== s);
  });
  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.toggle('active', l.dataset.s === s);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  closeMenu();
};

window.filterAndGoToCatalog = function(cat) {
  setCatFilter(cat);
  showSection('catalog');
};

window.focusSearch = function() {
  setTimeout(() => {
    const s = document.getElementById('catalog-search');
    if (s) s.focus();
  }, 100);
};

window.toggleMenu = function() {
  document.getElementById('nav-links').classList.toggle('open');
};

function closeMenu() {
  document.getElementById('nav-links')?.classList.remove('open');
}

// ── Rendering ──────────────────────────────────────────────────
function renderAll() {
  renderHome();
  renderCatalog();
  renderFeaturedPage();
  updateCounts();
}

function renderHome() {
  const featured = products.filter(p => p.featured).slice(0, 4);
  const hf = document.getElementById('home-featured');
  if (!hf) return;
  hf.innerHTML = featured.length
    ? featured.map((p, i) => cardHTML(p, i * 0.08)).join('')
    : '<div class="empty-state"><div class="empty-icon">💎</div><div class="empty-text">Nenhum destaque ainda.</div></div>';
  const statEl = document.getElementById('stat-total');
  if (statEl) statEl.textContent = products.length + '+';
}

window.renderCatalog = function() {
  const filtered = getFiltered();
  const grid  = document.getElementById('catalog-grid');
  const empty = document.getElementById('catalog-empty');
  const count = document.getElementById('results-count');
  if (!grid) return;
  if (count) count.textContent = filtered.length + ' peça' + (filtered.length !== 1 ? 's' : '');
  if (filtered.length === 0) {
    grid.innerHTML = '';
    empty?.classList.remove('hidden');
  } else {
    empty?.classList.add('hidden');
    grid.innerHTML = filtered.map((p, i) => cardHTML(p, i * 0.04)).join('');
  }
};

function renderFeaturedPage() {
  const featured = products.filter(p => p.featured);
  const fg = document.getElementById('featured-grid');
  const fe = document.getElementById('featured-empty');
  if (fg) fg.innerHTML = featured.map((p, i) => cardHTML(p, i * 0.06)).join('');
  if (fe) fe.classList.toggle('hidden', featured.length > 0);
}

function updateCounts() {
  (settings.categories || ['Joias', 'Semijoias', 'Prata', 'Bijuterias']).forEach(cat => {
    const el = document.getElementById('count-' + cat);
    if (!el) return;
    const n = products.filter(p => p.category === cat).length;
    el.textContent = n + ' peça' + (n !== 1 ? 's' : '');
  });
}

// ── Category UI ────────────────────────────────────────────────
const CAT_ICONS = { Joias: '💍', Semijoias: '✨', Prata: '🔘', Bijuterias: '🌸' };

function renderCategoryFilters(categories) {
  const tabsEl = document.getElementById('filter-tabs');
  if (!tabsEl) return;
  const tabs = [
    `<button class="filter-tab ${currentFilter === 'Todas' ? 'active' : ''}" data-cat="Todas" onclick="setCatFilter('Todas')">Todas</button>`,
    ...categories.map(c =>
      `<button class="filter-tab ${currentFilter === c ? 'active' : ''}" data-cat="${esc(c)}" onclick="setCatFilter('${esc(c)}')">${esc(c)}</button>`
    )
  ];
  tabsEl.innerHTML = tabs.join('');
}

function renderCategoryCards(categories) {
  const grid = document.getElementById('cat-grid-dynamic');
  if (!grid) return;
  grid.innerHTML = categories.map(c => `
    <div class="cat-card" onclick="filterAndGoToCatalog('${esc(c)}')">
      <div class="cat-icon-wrap">${CAT_ICONS[c] || '💎'}</div>
      <div class="cat-name">${esc(c)}</div>
      <div class="cat-count" id="count-${esc(c)}">— peças</div>
      <div class="cat-arrow">→</div>
    </div>
  `).join('');
  updateCounts();
}

// ── Filters ────────────────────────────────────────────────────
window.setCatFilter = function(cat) {
  currentFilter = cat;
  document.querySelectorAll('.filter-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.cat === cat);
  });
  renderCatalog();
};

function getFiltered() {
  const q = (document.getElementById('catalog-search')?.value || '').toLowerCase().trim();
  return products.filter(p => {
    if (!p.active) return false;
    const mc = currentFilter === 'Todas' || p.category === currentFilter;
    const mq = !q || [p.name, p.description, p.code, p.category]
      .some(v => (v || '').toLowerCase().includes(q));
    return mc && mq;
  });
}

// ── Product Card HTML ──────────────────────────────────────────
function cardHTML(p, delay) {
  const thumb = p.thumbnail || p.images?.[0] || '';
  const imgInner = thumb
    ? `<img src="${esc(thumb)}" alt="${esc(p.name)}" loading="lazy" style="width:100%;height:100%;object-fit:cover"/>`
    : `<span style="font-size:68px">💎</span>`;
  const price = p.onSale && p.salePrice
    ? `<div>
        <span class="product-price">${fmt(p.salePrice)}</span>
        <span class="product-price-original">${fmt(p.price)}</span>
       </div>`
    : `<div class="product-price">${fmt(p.price)}</div>`;

  return `<div class="product-card" style="animation-delay:${delay}s" onclick="openProduct('${esc(p.id)}')" tabindex="0" role="button" aria-label="Ver ${esc(p.name)}">
    ${p.featured ? '<div class="feat-badge">★ Destaque</div>' : ''}
    ${p.onSale   ? '<div class="sale-badge">Promoção</div>'   : ''}
    <div class="product-img-wrap">
      <div class="product-img">${imgInner}</div>
      <div class="product-overlay"><span class="product-overlay-btn">Ver Produto</span></div>
    </div>
    <div class="product-info">
      <div class="product-cat">${esc(p.category)}</div>
      <div class="product-name">${esc(p.name)}</div>
      <div class="product-desc">${esc(p.description)}</div>
      <div class="product-foot">
        ${price}
        <span class="badge ${p.stock > 5 ? 'badge-green' : p.stock > 0 ? 'badge-rose' : 'badge-red'}">
          ${p.stock > 0 ? (p.stock > 5 ? 'Disponível' : p.stock + ' restantes') : 'Esgotado'}
        </span>
      </div>
    </div>
  </div>`;
}

// ── Product Detail Modal ───────────────────────────────────────
window.openProduct = async function(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;

  // Track view (fire & forget)
  trackProductView(id);

  const allImgs = p.images?.length ? p.images : [];
  const displayPrice = p.onSale && p.salePrice
    ? `<div class="detail-price-sale">
        <span class="detail-price">${fmt(p.salePrice)}</span>
        <span class="original">${fmt(p.price)}</span>
       </div>`
    : `<div class="detail-price">${fmt(p.price)}</div>`;

  const mainImg = allImgs[0]
    ? `<img src="${esc(allImgs[0])}" alt="${esc(p.name)}" style="width:100%;height:100%;object-fit:cover"/>`
    : `<span style="font-size:88px">💎</span>`;

  const thumbs = allImgs.length > 1
    ? `<div class="detail-thumbs">${allImgs.map((img, i) => `
        <div class="detail-thumb ${i === 0 ? 'active' : ''}"
             onclick="setDetailImg(this,'${esc(img)}')"
             tabindex="0">
          <img src="${esc(img)}" loading="lazy" style="width:100%;height:100%;object-fit:cover"/>
        </div>`).join('')}</div>`
    : '';

  const wa = (settings.waNumber || '').replace(/\D/g, '');
  const waMsg = encodeURIComponent(`Olá! Quero informações sobre: ${p.name} (Cód: ${p.code})`);

  document.getElementById('detail-title').textContent = p.name;
  document.getElementById('detail-content').innerHTML = `
    <div class="detail-grid">
      <div class="detail-img-col">
        <div class="detail-main-img" id="detail-main">${mainImg}</div>
        ${thumbs}
      </div>
      <div class="detail-info">
        <div class="detail-cat">✦ ${esc(p.category)}</div>
        <h2 class="detail-name">${esc(p.name)}</h2>
        <div class="detail-code">Código: ${esc(p.code)}${p.sku ? ' · SKU: ' + esc(p.sku) : ''}</div>
        <hr class="detail-sep"/>
        ${displayPrice}
        <div class="detail-desc">${esc(p.description)}</div>
        <div>${p.stock > 0
          ? `<span class="badge ${p.stock > 5 ? 'badge-green' : 'badge-rose'}">Em estoque: ${p.stock} unid.</span>`
          : `<span class="badge badge-red">Esgotado</span>`}
        </div>
        ${p.stock > 0
          ? `<button class="btn btn-primary" style="margin-top:8px" onclick="openPurchase('${esc(p.id)}')">🛍️ Quero Comprar</button>`
          : `<button class="btn btn-secondary" style="margin-top:8px;opacity:.45;cursor:not-allowed" disabled>Produto Esgotado</button>`}
        <div style="margin-top:14px;padding-top:13px;border-top:1px solid var(--cream2)">
          <a href="https://wa.me/${wa}?text=${waMsg}" target="_blank" rel="noopener"
             style="font-size:11px;color:var(--rose-d);letter-spacing:.5px;display:inline-flex;align-items:center;gap:5px">
            💬 Tirar dúvidas no WhatsApp
          </a>
        </div>
      </div>
    </div>`;

  openModal('modal-detail');
  currentProduct = p;
};

window.setDetailImg = function(el, src) {
  const c = document.getElementById('detail-main');
  if (c) c.innerHTML = `<img src="${esc(src)}" style="width:100%;height:100%;object-fit:cover"/>`;
  document.querySelectorAll('.detail-thumb').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
};

// ── Purchase Modal ─────────────────────────────────────────────
window.openPurchase = function(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  currentProduct = p;
  deliveryOpt    = '';
  appliedCoupon  = null;

  const thumb = p.thumbnail || p.images?.[0] || '';
  document.getElementById('purchase-bar').innerHTML = `
    <div class="purchase-img">
      ${thumb ? `<img src="${esc(thumb)}" style="width:100%;height:100%;object-fit:cover"/>` : '💎'}
    </div>
    <div>
      <div class="purchase-name">${esc(p.name)}</div>
      <div class="purchase-code">Código: ${esc(p.code)}</div>
      <div class="purchase-price" id="purchase-price-display">${fmt(p.onSale && p.salePrice ? p.salePrice : p.price)}</div>
    </div>`;

  // Reset form
  ['p-name', 'p-phone', 'p-city', 'p-address', 'p-coupon'].forEach(fid => {
    const el = document.getElementById(fid);
    if (el) el.value = '';
  });
  document.querySelectorAll('.radio-opt').forEach(el => el.classList.remove('sel'));
  document.querySelectorAll('input[name="delivery"]').forEach(el => el.checked = false);
  const cfb = document.getElementById('coupon-feedback');
  if (cfb) cfb.innerHTML = '';

  closeModal('modal-detail');
  openModal('modal-purchase');
};

window.selDelivery = function(val) {
  deliveryOpt = val;
  document.querySelectorAll('.radio-opt').forEach(el => el.classList.remove('sel'));
  document.getElementById('opt-' + val)?.classList.add('sel');
  const radio = document.getElementById('r-' + val);
  if (radio) radio.checked = true;
};

window.maskPhone = function(el) {
  let v = el.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 10) v = v.replace(/^(\d{2})(\d{1})(\d{4})(\d{4})$/, '($1) $2 $3-$4');
  else if (v.length > 6) v = v.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3');
  else if (v.length > 2) v = v.replace(/^(\d{2})(\d+)$/, '($1) $2');
  el.value = v;
};

window.applyCoupon = async function() {
  const code = document.getElementById('p-coupon')?.value.trim();
  const cfb  = document.getElementById('coupon-feedback');
  if (!code) return;
  if (cfb) cfb.innerHTML = '<span style="color:var(--adm-muted);font-size:10.5px">Verificando...</span>';
  const result = await validateCoupon(code);
  if (result.valid) {
    appliedCoupon = result.coupon;
    const p = currentProduct;
    const basePrice = p.onSale && p.salePrice ? p.salePrice : p.price;
    const discounted = result.coupon.type === 'fixed'
      ? Math.max(0, basePrice - result.coupon.discount)
      : basePrice * (1 - result.coupon.discount / 100);
    const priceEl = document.getElementById('purchase-price-display');
    if (priceEl) priceEl.innerHTML = `${fmt(discounted)} <span style="text-decoration:line-through;font-size:14px;color:var(--dark3)">${fmt(basePrice)}</span>`;
    if (cfb) cfb.innerHTML = `<span class="coupon-feedback valid">✓ Cupom aplicado! ${result.coupon.type === 'fixed' ? fmt(result.coupon.discount) + ' de desconto' : result.coupon.discount + '% de desconto'}</span>`;
  } else {
    appliedCoupon = null;
    if (cfb) cfb.innerHTML = `<span class="coupon-feedback invalid">✕ ${esc(result.reason)}</span>`;
  }
};

window.sendWhatsApp = async function() {
  if (!currentProduct) return;
  const p       = currentProduct;
  const name    = document.getElementById('p-name')?.value.trim();
  const phone   = document.getElementById('p-phone')?.value.trim();
  const city    = document.getElementById('p-city')?.value.trim();
  const address = document.getElementById('p-address')?.value.trim();

  if (!name)    { toast('Informe seu nome completo.', 'error'); return; }
  if (!phone || phone.replace(/\D/g,'').length < 10) { toast('Informe um telefone válido.', 'error'); return; }
  if (!city)    { toast('Informe sua cidade.', 'error'); return; }
  if (!address) { toast('Informe seu endereço completo.', 'error'); return; }
  if (!deliveryOpt) { toast('Selecione a forma de recebimento.', 'error'); return; }

  const basePrice   = p.onSale && p.salePrice ? p.salePrice : p.price;
  const finalPrice  = appliedCoupon
    ? (appliedCoupon.type === 'fixed'
        ? Math.max(0, basePrice - appliedCoupon.discount)
        : basePrice * (1 - appliedCoupon.discount / 100))
    : basePrice;
  const rec = deliveryOpt === 'entrega' ? '🚚 Entrega' : '🏪 Retirar na loja';
  const couponLine = appliedCoupon ? `\n*Cupom:* ${appliedCoupon.code}` : '';

  const msg = `Olá! Quero comprar uma joia! 💍\n\n*Produto:* ${p.name}\n*Código:* ${p.code}\n*Valor:* ${fmt(finalPrice)}${couponLine}\n\n━━━━━━━━━━━━━━━━━\n*Nome:* ${name}\n*Telefone:* ${phone}\n*Cidade:* ${city}\n*Endereço:* ${address}\n*Recebimento:* ${rec}\n━━━━━━━━━━━━━━━━━\n\nAguardo retorno! 😊`;

  const wa = (settings.waNumber || '').replace(/\D/g, '');
  window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, '_blank');

  // Track order (fire & forget)
  trackProductOrder(p.id);

  closeModal('modal-purchase');
  toast('Redirecionando para o WhatsApp...', 'success');
};

// ── Modal Helpers ──────────────────────────────────────────────
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  // Focus trap
  setTimeout(() => {
    const first = el.querySelector('button, input, [tabindex]');
    if (first) first.focus();
  }, 50);
}

window.closeModal = function(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  document.body.style.overflow = '';
};

// ── Utility ────────────────────────────────────────────────────
function showLoading(show) {
  const el = document.getElementById('site-loading');
  if (el) el.classList.toggle('hidden', !show);
}

function formatPhone(digits) {
  digits = (digits || '').replace(/\D/g, '');
  if (digits.length === 13) digits = digits.slice(2);
  if (digits.length === 11) return `(${digits.slice(0,2)}) ${digits.slice(2,3)} ${digits.slice(3,7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0,2)}) ${digits.slice(2,6)}-${digits.slice(6)}`;
  return digits;
}

// ── Toast ──────────────────────────────────────────────────────
window.toast = function(msg, type = 'info') {
  const icons = { success: '✓', error: '✕', info: '✦' };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || '✦'}</span>${esc(msg)}`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(40px)';
    el.style.transition = 'all .3s';
    setTimeout(() => el.remove(), 300);
  }, 3500);
};
