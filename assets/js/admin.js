// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Admin Panel Logic
//  assets/js/admin.js · v2.0
// ═══════════════════════════════════════════════════════════════

import { login, logout, requireAuth, getCurrentUser, onAuthChange } from './auth.js';
import {
  getAllProducts, getProduct, addProduct, updateProduct, deleteProduct,
  subscribeProducts, getSettings, saveSettings,
  getAnalytics, resetAnalytics, getAuditLog,
  getCoupons, saveCoupon, deleteCoupon,
  exportBackup, restoreProductsFromBackup, esc, fmt
} from './db.js';
import { uploadProductImages, uploadLogo, uploadBanner, createPreview, deleteImage } from './storage.js';

// ── State ──────────────────────────────────────────────────────
let products       = [];
let settings       = {};
let coupons        = [];
let currentView    = 'dashboard';
let editingId      = null;
let pendingImages  = [];   // { file, preview } awaiting upload
let existingImages = [];   // already-uploaded URLs for the product being edited
let unsubProducts  = null;
let currentUser    = null;

// ══════════════════════════════════════════════════════════════
//  BOOT
// ══════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
  // Render login page while auth resolves
  renderLogin();

  onAuthChange(async user => {
    currentUser = user;
    if (user) {
      await bootAdmin();
    } else {
      showLoginPage();
    }
  });
});

async function bootAdmin() {
  document.getElementById('login-page').classList.add('hidden');
  document.getElementById('admin-panel').classList.remove('hidden');

  // Set user display
  const emailEl = document.getElementById('adm-user-email');
  if (emailEl) emailEl.textContent = currentUser.email;

  // Subscribe to live products
  if (unsubProducts) unsubProducts();
  unsubProducts = subscribeProducts(list => {
    products = list;
    if (currentView === 'products') renderProductList();
    if (currentView === 'dashboard') renderDashboard();
  });

  // Load settings
  settings = await getSettings();

  // Navigate to dashboard
  adminNav('dashboard');
}

// ── Login ──────────────────────────────────────────────────────
function renderLogin() {
  const logoSrc = ''; // Will be loaded if settings are public
  document.getElementById('login-page').classList.remove('hidden');
  document.getElementById('admin-panel').classList.add('hidden');
}

function showLoginPage() {
  document.getElementById('login-page').classList.remove('hidden');
  document.getElementById('admin-panel').classList.add('hidden');
}

window.doLogin = async function() {
  const email = document.getElementById('login-email')?.value.trim();
  const pass  = document.getElementById('login-pass')?.value;
  const err   = document.getElementById('login-err');
  const btn   = document.getElementById('login-btn');

  if (!email || !pass) {
    showLoginErr('Preencha e-mail e senha.');
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Entrando…';
  if (err) err.classList.remove('show');

  try {
    await login(email, pass);
    // onAuthChange fires automatically
  } catch (e) {
    showLoginErr(e.message);
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
};

function showLoginErr(msg) {
  const el = document.getElementById('login-err');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
}

// Allow Enter key on login form
document.addEventListener('DOMContentLoaded', () => {
  ['login-email', 'login-pass'].forEach(id => {
    document.getElementById(id)?.addEventListener('keydown', e => {
      if (e.key === 'Enter') window.doLogin();
    });
  });
});

window.doLogout = async function() {
  if (!confirm('Sair do painel administrativo?')) return;
  if (unsubProducts) { unsubProducts(); unsubProducts = null; }
  await logout();
};

// ══════════════════════════════════════════════════════════════
//  NAVIGATION
// ══════════════════════════════════════════════════════════════
window.adminNav = async function(view) {
  currentView = view;
  document.querySelectorAll('.adm-nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });

  const content = document.getElementById('adm-content');
  content.innerHTML = '<div class="adm-loading"><div class="adm-spinner"></div> Carregando…</div>';

  switch (view) {
    case 'dashboard': await renderDashboard(); break;
    case 'products':  renderProductList();      break;
    case 'layout':    await renderLayout();     break;
    case 'marketing': await renderMarketing();  break;
    case 'analytics': await renderAnalytics();  break;
    case 'audit':     await renderAuditLog();   break;
  }
};

function getContent() {
  return document.getElementById('adm-content');
}

// ══════════════════════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════════════════════
async function renderDashboard() {
  const analytics = await getAnalytics();
  const active    = products.filter(p => p.active).length;
  const featured  = products.filter(p => p.featured).length;
  const lowStock  = products.filter(p => p.stock > 0 && p.stock <= 5).length;
  const outStock  = products.filter(p => p.stock === 0).length;

  const topProducts = analytics.topByViews.slice(0, 5);
  const topByOrders = analytics.topByOrders.slice(0, 5);

  // Merge product names
  async function withNames(list) {
    return list.map(stat => {
      const prod = products.find(p => p.id === stat.id);
      return { ...stat, name: prod?.name || 'Produto removido' };
    });
  }
  const tvList = await withNames(topProducts);
  const toList = await withNames(topByOrders);

  const maxViews  = Math.max(...tvList.map(p => p.views  || 0), 1);
  const maxOrders = Math.max(...toList.map(p => p.orders || 0), 1);

  getContent().innerHTML = `
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:28px;flex-wrap:wrap;gap:10px">
    <h1 style="font-family:var(--font-display);font-size:26px;font-weight:600;color:var(--adm-text)">Dashboard</h1>
    <span style="font-size:10px;color:var(--adm-muted);letter-spacing:.5px">${new Date().toLocaleDateString('pt-BR',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</span>
  </div>

  <div class="stats-grid">
    ${statCard('📦', 'Produtos Ativos',   active,                           'de ' + products.length + ' total')}
    ${statCard('👁️', 'Visualizações',     analytics.global.totalViews || 0, 'acumulado')}
    ${statCard('🛒', 'Pedidos via WA',    analytics.global.totalOrders || 0,'acumulado')}
    ${statCard('⚠️', 'Estoque Baixo',     lowStock,                         outStock + ' esgotados', lowStock > 0 || outStock > 0 ? 'color:#e5a373' : '')}
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
    <div class="chart-card">
      <div class="chart-card-title">Top Visualizações</div>
      <div class="chart-card-sub">Produtos mais vistos</div>
      ${tvList.length ? tvList.map((p, i) => barRow(i+1, p.name, p.views||0, maxViews, '')).join('') : '<p style="font-size:12px;color:var(--adm-muted)">Sem dados ainda.</p>'}
    </div>
    <div class="chart-card">
      <div class="chart-card-title">Top Pedidos</div>
      <div class="chart-card-sub">Produtos mais pedidos via WhatsApp</div>
      ${toList.length ? toList.map((p, i) => barRow(i+1, p.name, p.orders||0, maxOrders, 'bar-fill-views')).join('') : '<p style="font-size:12px;color:var(--adm-muted)">Sem dados ainda.</p>'}
    </div>
  </div>

  ${lowStock > 0 || outStock > 0 ? `
  <div class="chart-card" style="margin-top:16px;border-color:rgba(229,163,115,.2)">
    <div class="chart-card-title" style="color:#e5a373">⚠️ Alertas de Estoque</div>
    <div class="chart-card-sub">Produtos que precisam de atenção</div>
    ${products.filter(p => p.stock <= 5 && p.active).slice(0,10).map(p => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.04)">
        <span style="font-size:12.5px;color:var(--adm-text)">${esc(p.name)}</span>
        <span class="${p.stock === 0 ? 'adm-badge-red' : 'adm-badge-rose'} badge" style="padding:3px 9px;font-size:9px">
          ${p.stock === 0 ? 'Esgotado' : p.stock + ' restantes'}
        </span>
      </div>`).join('')}
  </div>` : ''}

  <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">
    <button class="btn-adm-primary" onclick="adminNav('products')">📦 Gerenciar Produtos</button>
    <button class="btn-adm-outline" onclick="doExportBackup()">⬇️ Exportar Backup</button>
    <button class="btn-adm-outline" style="color:#e57373;border-color:rgba(229,115,115,.3)" onclick="confirmResetAnalytics()">🔄 Zerar Analytics</button>
  </div>`;
}

function statCard(icon, label, value, sub, style = '') {
  return `<div class="stat-card">
    <div class="stat-icon">${icon}</div>
    <div class="stat-label">${label}</div>
    <div class="stat-value" style="${style}">${value}</div>
    <div class="stat-sub">${sub}</div>
  </div>`;
}

function barRow(rank, name, value, max, fillClass) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return `<div class="bar-row">
    <div class="bar-rank">${rank}</div>
    <div class="bar-info">
      <div class="bar-label">
        <span class="bar-name" title="${esc(name)}">${esc(name)}</span>
        <span class="bar-value">${value}</span>
      </div>
      <div class="bar-track"><div class="bar-fill ${fillClass}" style="width:${pct}%"></div></div>
    </div>
  </div>`;
}

window.confirmResetAnalytics = function() {
  if (!confirm('⚠️ Isso zerará TODAS as estatísticas de visualizações e pedidos. Continuar?')) return;
  resetAnalytics(currentUser?.uid).then(() => {
    toast('Analytics zerado com sucesso.', 'success');
    renderDashboard();
  }).catch(e => toast('Erro: ' + e.message, 'error'));
};

// ══════════════════════════════════════════════════════════════
//  PRODUCTS — LIST
// ══════════════════════════════════════════════════════════════
function renderProductList() {
  const active  = products.filter(p => p.active).length;
  const outOfSt = products.filter(p => p.stock === 0 && p.active).length;

  getContent().innerHTML = `
  <div class="tbl-header">
    <div>
      <div class="tbl-title">Produtos</div>
      <div style="font-size:10.5px;color:var(--adm-muted);margin-top:3px">${active} ativos · ${outOfSt} esgotados</div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="adm-search">
        <span>🔍</span>
        <input id="prod-search" placeholder="Buscar produto…" oninput="filterProductList()" autocomplete="off"/>
      </div>
      <button class="btn-adm-primary" onclick="showProductForm()">＋ Novo Produto</button>
    </div>
  </div>
  <table class="prod-table" id="prod-table"><thead>
    <tr>
      <th>Produto</th><th>Categoria</th><th>Preço</th>
      <th>Estoque</th><th>Status</th><th>Ações</th>
    </tr>
  </thead><tbody id="prod-tbody"></tbody></table>
  <div class="adm-cards" id="prod-cards"></div>
  <div id="prod-empty" class="hidden" style="text-align:center;padding:48px 20px;color:var(--adm-muted);font-size:13px">
    Nenhum produto encontrado.
  </div>`;

  renderProductRows(products);
}

function renderProductRows(list) {
  const tbody  = document.getElementById('prod-tbody');
  const cards  = document.getElementById('prod-cards');
  const empty  = document.getElementById('prod-empty');
  if (!tbody) return;
  if (!list.length) {
    if (tbody)  tbody.innerHTML = '';
    if (cards)  cards.innerHTML = '';
    if (empty)  empty.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  const rows = list.map(p => {
    const thumb = p.thumbnail || p.images?.[0] || '';
    const imgEl = thumb
      ? `<img src="${esc(thumb)}" style="width:100%;height:100%;object-fit:cover"/>`
      : `<span style="font-size:20px">💎</span>`;
    const stockBadge = p.stock === 0
      ? `<span class="badge adm-badge-red">Esgotado</span>`
      : p.stock <= 5
        ? `<span class="badge adm-badge-rose">${p.stock} restante${p.stock !== 1 ? 's' : ''}</span>`
        : `<span class="badge adm-badge-green">${p.stock} un.</span>`;
    return `<tr>
      <td><div class="tbl-cell">
        <div class="tbl-img">${imgEl}</div>
        <div>
          <div class="tbl-pname">${esc(p.name)}</div>
          <div class="tbl-pcode">${esc(p.code)}${p.featured ? ' · ★ Destaque' : ''}${p.onSale ? ' · 🏷️ Promoção' : ''}</div>
        </div>
      </div></td>
      <td><span class="badge adm-badge-gray" style="font-size:9px">${esc(p.category)}</span></td>
      <td style="font-family:var(--font-display);font-size:14px;color:var(--rose-l)">
        ${p.onSale && p.salePrice ? fmt(p.salePrice) + `<span style="font-size:10px;color:var(--adm-muted);text-decoration:line-through;display:block">${fmt(p.price)}</span>` : fmt(p.price)}
      </td>
      <td>${stockBadge}</td>
      <td><span class="badge ${p.active ? 'adm-badge-green' : 'adm-badge-gray'}">${p.active ? 'Ativo' : 'Inativo'}</span></td>
      <td><div class="tbl-actions">
        <button class="btn-adm-outline btn-adm-sm" onclick="showProductForm('${esc(p.id)}')">✏️ Editar</button>
        <button class="btn-danger btn-adm-sm" onclick="confirmDeleteProduct('${esc(p.id)}','${esc(p.name).replace(/'/g,'\\\'').slice(0,30)}')">🗑</button>
      </div></td>
    </tr>`;
  });
  tbody.innerHTML = rows.join('');

  // Mobile cards
  if (cards) {
    cards.innerHTML = list.map(p => {
      const thumb = p.thumbnail || p.images?.[0] || '';
      return `<div class="adm-card">
        <div class="tbl-img">${thumb ? `<img src="${esc(thumb)}" style="width:100%;height:100%;object-fit:cover"/>` : '💎'}</div>
        <div class="adm-card-info">
          <div style="font-size:13px;font-weight:500;color:var(--adm-text)">${esc(p.name)}</div>
          <div style="font-size:10px;color:var(--adm-muted);margin:2px 0">${esc(p.code)} · ${esc(p.category)}</div>
          <div style="font-family:var(--font-display);font-size:15px;color:var(--rose-l)">${fmt(p.onSale && p.salePrice ? p.salePrice : p.price)}</div>
          <div style="margin-top:5px"><span class="badge ${p.active ? 'adm-badge-green' : 'adm-badge-gray'}" style="font-size:8.5px">${p.active ? 'Ativo' : 'Inativo'}</span></div>
        </div>
        <div class="adm-card-actions">
          <button class="btn-adm-outline btn-adm-sm" onclick="showProductForm('${esc(p.id)}')">✏️</button>
          <button class="btn-danger btn-adm-sm" onclick="confirmDeleteProduct('${esc(p.id)}','${esc(p.name).slice(0,20)}')">🗑</button>
        </div>
      </div>`;
    }).join('');
  }
}

window.filterProductList = function() {
  const q = document.getElementById('prod-search')?.value.toLowerCase().trim() || '';
  const filtered = !q ? products : products.filter(p =>
    [p.name, p.code, p.category, p.sku].some(v => (v||'').toLowerCase().includes(q))
  );
  renderProductRows(filtered);
};

window.confirmDeleteProduct = function(id, name) {
  if (!confirm(`Excluir "${name}"?\n\nO produto será desativado. Para exclusão permanente, use "hard delete".`)) return;
  deleteProduct(id, currentUser?.uid, false)
    .then(() => toast('Produto desativado.', 'success'))
    .catch(e => toast('Erro: ' + e.message, 'error'));
};

// ══════════════════════════════════════════════════════════════
//  PRODUCTS — FORM (Add / Edit)
// ══════════════════════════════════════════════════════════════
window.showProductForm = async function(id = null) {
  editingId      = id;
  pendingImages  = [];
  existingImages = [];
  let p          = null;

  if (id) {
    p = await getProduct(id);
    if (p) existingImages = [...(p.images || [])];
  }

  const cats = settings.categories || ['Joias', 'Semijoias', 'Prata', 'Bijuterias'];

  getContent().innerHTML = `
  <button class="back-btn" onclick="adminNav('products')">← Voltar para lista</button>
  <div class="form-wrap">
    <div class="form-wrap-title">${id ? '✏️ Editar Produto' : '＋ Novo Produto'}</div>

    <div class="form-grid">
      <div>
        <label class="adm-label">Nome do Produto <span class="req">*</span></label>
        <input class="adm-input" id="f-name" maxlength="200" placeholder="Ex: Anel Solitário Rose Gold"
               value="${p ? esc(p.name) : ''}"/>
      </div>
      <div>
        <label class="adm-label">Código Único <span class="req">*</span></label>
        <input class="adm-input" id="f-code" maxlength="50" placeholder="Ex: ANEL-001"
               value="${p ? esc(p.code) : ''}" style="text-transform:uppercase"/>
        <div class="form-hint">Código de identificação exclusivo do produto.</div>
      </div>
      <div>
        <label class="adm-label">Categoria <span class="req">*</span></label>
        <select class="adm-input" id="f-cat">
          ${cats.map(c => `<option value="${esc(c)}" ${p?.category===c?'selected':''}>${esc(c)}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="adm-label">SKU</label>
        <input class="adm-input" id="f-sku" maxlength="100" placeholder="Ex: NDS-ANL-001"
               value="${p ? esc(p.sku||'') : ''}"/>
      </div>
      <div>
        <label class="adm-label">Preço Original (R$) <span class="req">*</span></label>
        <input class="adm-input" id="f-price" type="number" step="0.01" min="0.01"
               placeholder="0,00" value="${p ? p.price : ''}"/>
      </div>
      <div>
        <label class="adm-label">Preço Promocional (R$)</label>
        <input class="adm-input" id="f-sale-price" type="number" step="0.01" min="0"
               placeholder="Deixe vazio se não houver" value="${p?.salePrice || ''}"/>
        <div class="form-hint">Preencha para ativar a promoção.</div>
      </div>
      <div>
        <label class="adm-label">Estoque <span class="req">*</span></label>
        <input class="adm-input" id="f-stock" type="number" min="0" step="1"
               placeholder="0" value="${p ? p.stock : '0'}"/>
      </div>
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <label class="check-wrap" style="flex:1">
          <input type="checkbox" id="f-featured" ${p?.featured ? 'checked' : ''}/>
          <label for="f-featured">★ Produto em Destaque</label>
        </label>
        <label class="check-wrap" style="flex:1">
          <input type="checkbox" id="f-active" ${!p || p.active ? 'checked' : ''}/>
          <label for="f-active">✓ Produto Ativo</label>
        </label>
      </div>
      <div class="full">
        <label class="adm-label">Descrição</label>
        <textarea class="adm-input" id="f-desc" rows="4" maxlength="2000"
                  placeholder="Descreva o produto: material, tamanho, características…">${p ? esc(p.description||'') : ''}</textarea>
      </div>
    </div>

    <div style="margin-top:22px">
      <label class="adm-label">Imagens do Produto (máx. 10)</label>
      <div class="upload-area" id="img-drop" tabindex="0">
        <input type="file" id="img-input" accept="image/*" multiple onchange="handleImgSelect(this)"/>
        <div class="upload-icon">🖼️</div>
        <div class="upload-text">
          <strong>Clique ou arraste imagens aqui</strong>
          JPG, PNG ou WEBP · Máx. 5MB cada
        </div>
      </div>
      <div class="upload-previews" id="upload-previews"></div>
      ${existingImages.length ? `
      <div style="margin-top:10px">
        <div class="adm-label" style="margin-bottom:8px">Imagens existentes</div>
        <div class="upload-previews" id="existing-previews">
          ${existingImages.map((url, i) => `
            <div class="upload-thumb" id="eimg-${i}">
              <img src="${esc(url)}" alt="Imagem ${i+1}"/>
              <button class="del" onclick="removeExistingImage(${i})" title="Remover">✕</button>
            </div>`).join('')}
        </div>
      </div>` : ''}
    </div>

    <div class="form-actions">
      <button class="btn-adm-outline" onclick="adminNav('products')">Cancelar</button>
      <button class="btn-adm-primary" id="save-btn" onclick="saveProduct()">
        ${id ? '💾 Salvar Alterações' : '＋ Criar Produto'}
      </button>
    </div>
  </div>`;

  // Drag-and-drop
  const drop = document.getElementById('img-drop');
  drop?.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag-over'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('drag-over'));
  drop?.addEventListener('drop', e => {
    e.preventDefault();
    drop.classList.remove('drag-over');
    handleFiles([...e.dataTransfer.files]);
  });
};

window.handleImgSelect = function(input) {
  handleFiles([...input.files]);
  input.value = ''; // reset so same file can be re-selected
};

async function handleFiles(files) {
  const max   = 10;
  const total = pendingImages.length + existingImages.length;
  const slots = max - total;
  if (slots <= 0) { toast('Limite de 10 imagens atingido.', 'error'); return; }
  const allowed = files.filter(f => f.type.startsWith('image/')).slice(0, slots);

  for (const file of allowed) {
    try {
      const preview = await createPreview(file, 200);
      pendingImages.push({ file, preview });
    } catch (e) { console.warn('preview error', e); }
  }
  renderPreviews();
}

function renderPreviews() {
  const container = document.getElementById('upload-previews');
  if (!container) return;
  container.innerHTML = pendingImages.map((img, i) => `
    <div class="upload-thumb">
      <img src="${img.preview}" alt="Preview ${i+1}"/>
      <button class="del" onclick="removePending(${i})" title="Remover">✕</button>
    </div>`).join('');
}

window.removePending = function(i) {
  pendingImages.splice(i, 1);
  renderPreviews();
};

window.removeExistingImage = function(i) {
  existingImages.splice(i, 1);
  const el = document.getElementById('existing-previews');
  if (!el) return;
  el.innerHTML = existingImages.map((url, idx) => `
    <div class="upload-thumb" id="eimg-${idx}">
      <img src="${esc(url)}" alt="Imagem ${idx+1}"/>
      <button class="del" onclick="removeExistingImage(${idx})" title="Remover">✕</button>
    </div>`).join('');
};

window.saveProduct = async function() {
  const btn    = document.getElementById('save-btn');
  const name   = document.getElementById('f-name')?.value.trim();
  const code   = document.getElementById('f-code')?.value.trim().toUpperCase();
  const cat    = document.getElementById('f-cat')?.value;
  const price  = parseFloat(document.getElementById('f-price')?.value);
  const salePrice = parseFloat(document.getElementById('f-sale-price')?.value) || null;
  const stock  = parseInt(document.getElementById('f-stock')?.value) || 0;
  const desc   = document.getElementById('f-desc')?.value.trim();
  const sku    = document.getElementById('f-sku')?.value.trim();
  const feat   = document.getElementById('f-featured')?.checked;
  const active = document.getElementById('f-active')?.checked;

  // Validation
  if (!name)             { toast('Nome é obrigatório.', 'error'); return; }
  if (!code)             { toast('Código é obrigatório.', 'error'); return; }
  if (!cat)              { toast('Categoria é obrigatória.', 'error'); return; }
  if (!price || price <= 0) { toast('Preço inválido.', 'error'); return; }
  if (salePrice !== null && salePrice >= price) {
    toast('Preço promocional deve ser menor que o preço original.', 'error'); return;
  }

  btn.disabled = true;
  btn.textContent = '⏳ Salvando…';

  try {
    let uploadedUrls = [...existingImages];

    // Upload new images if any
    if (pendingImages.length) {
      const productId = editingId || `temp_${Date.now()}`;
      toast('Enviando imagens…', 'info');

      for (let i = 0; i < pendingImages.length; i++) {
        const { file } = pendingImages[i];
        const { uploadImage } = await import('./storage.js');
        const url = await uploadImage(file, `products/${productId}`, pct => {
          btn.textContent = `⏳ Imagem ${i+1}/${pendingImages.length} (${pct}%)…`;
        });
        uploadedUrls.push(url);
      }
    }

    const data = {
      name, code, category: cat, price, salePrice, onSale: !!salePrice,
      stock, description: desc, sku, featured: feat, active,
      images: uploadedUrls,
      thumbnail: uploadedUrls[0] || '',
    };

    if (editingId) {
      await updateProduct(editingId, data, currentUser?.uid);
      toast('Produto atualizado com sucesso!', 'success');
    } else {
      await addProduct(data, currentUser?.uid);
      toast('Produto criado com sucesso!', 'success');
    }

    adminNav('products');
  } catch (e) {
    toast('Erro: ' + e.message, 'error');
    btn.disabled = false;
    btn.textContent = editingId ? '💾 Salvar Alterações' : '＋ Criar Produto';
  }
};

// ══════════════════════════════════════════════════════════════
//  LAYOUT SETTINGS
// ══════════════════════════════════════════════════════════════
async function renderLayout() {
  settings = await getSettings();
  const s = settings;

  getContent().innerHTML = `
  <h2 style="font-family:var(--font-display);font-size:24px;font-weight:600;color:var(--adm-text);margin-bottom:28px">Configurações de Layout</h2>

  <div class="form-wrap">
    <!-- LOGO -->
    <div class="settings-section">
      <div class="settings-section-title">Logomarca</div>
      <div class="settings-section-desc">Envie a logo em PNG com fundo transparente. Tamanho recomendado: 300×300px.</div>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        <div class="logo-current-preview">
          ${s.logoUrl ? `<img src="${esc(s.logoUrl)}" id="logo-preview-img"/>` : '<span style="font-size:24px;opacity:.3">🖼️</span>'}
        </div>
        <div>
          <label class="btn-adm-outline btn-adm-sm" style="cursor:pointer">
            📤 Escolher logo
            <input type="file" id="logo-file" accept="image/*" style="display:none" onchange="previewLogo(this)"/>
          </label>
          <div class="form-hint" style="margin-top:7px">JPG, PNG ou WEBP · Máx. 2MB</div>
          <div id="logo-upload-progress" style="display:none;margin-top:5px;font-size:10.5px;color:var(--rose-l)"></div>
        </div>
      </div>
    </div>
    <hr class="settings-divider"/>

    <!-- HERO TEXT -->
    <div class="settings-section">
      <div class="settings-section-title">Texto do Hero</div>
      <div class="settings-section-desc">Texto principal exibido na primeira dobra da página inicial.</div>
      <div class="form-grid" style="gap:12px">
        <div>
          <label class="adm-label">Título Principal</label>
          <input class="adm-input" id="s-hero-title" maxlength="100" value="${esc(s.heroTitle||'')}" placeholder="Ex: Joias que contam sua história"/>
        </div>
        <div>
          <label class="adm-label">Subtítulo</label>
          <input class="adm-input" id="s-hero-sub" maxlength="200" value="${esc(s.heroSubtitle||'')}" placeholder="Frase complementar…"/>
        </div>
      </div>
    </div>
    <hr class="settings-divider"/>

    <!-- LOCATION & WA -->
    <div class="settings-section">
      <div class="settings-section-title">WhatsApp & Localização</div>
      <div class="settings-section-desc">Número de WhatsApp com código do país e DDD. Será usado em todos os botões de compra.</div>
      <div class="form-grid" style="gap:12px">
        <div>
          <label class="adm-label">WhatsApp (com DDD)</label>
          <input class="adm-input" id="s-wa" type="tel" maxlength="20" value="${esc(s.waNumber||'')}" placeholder="5565999999999"/>
          <div class="form-hint">Formato: código do país + DDD + número. Ex: 5565984640818</div>
        </div>
        <div>
          <label class="adm-label">Localização exibida</label>
          <input class="adm-input" id="s-loc" maxlength="100" value="${esc(s.location||'')}" placeholder="Ex: Cuiabá & Várzea Grande · MT"/>
        </div>
      </div>
    </div>
    <hr class="settings-divider"/>

    <!-- SOCIAL -->
    <div class="settings-section">
      <div class="settings-section-title">Redes Sociais</div>
      <div class="settings-section-desc">Links completos dos perfis sociais. Deixe em branco para ocultar.</div>
      <div class="form-grid" style="gap:12px">
        <div>
          <label class="adm-label">Instagram</label>
          <input class="adm-input" id="s-ig" type="url" value="${esc(s.socialLinks?.instagram||'')}" placeholder="https://instagram.com/nadie.semijoias"/>
        </div>
        <div>
          <label class="adm-label">Facebook</label>
          <input class="adm-input" id="s-fb" type="url" value="${esc(s.socialLinks?.facebook||'')}" placeholder="https://facebook.com/..."/>
        </div>
        <div>
          <label class="adm-label">TikTok</label>
          <input class="adm-input" id="s-tt" type="url" value="${esc(s.socialLinks?.tiktok||'')}" placeholder="https://tiktok.com/@..."/>
        </div>
      </div>
    </div>
    <hr class="settings-divider"/>

    <!-- CATEGORIES -->
    <div class="settings-section">
      <div class="settings-section-title">Categorias</div>
      <div class="settings-section-desc">Categorias disponíveis no site. Uma por linha.</div>
      <textarea class="adm-input" id="s-cats" rows="5" placeholder="Joias&#10;Semijoias&#10;Prata&#10;Bijuterias">${(s.categories||[]).join('\n')}</textarea>
    </div>
    <hr class="settings-divider"/>

    <!-- FOOTER -->
    <div class="settings-section">
      <div class="settings-section-title">Rodapé</div>
      <div class="settings-section-desc">Texto de copyright exibido no rodapé do site.</div>
      <input class="adm-input" id="s-footer" maxlength="200" value="${esc(s.footerText||'')}" placeholder="© 2025 Nadiè Semijoias…"/>
    </div>

    <div class="form-actions">
      <button class="btn-adm-outline" onclick="adminNav('layout')">↩ Descartar</button>
      <button class="btn-adm-primary" id="layout-save-btn" onclick="saveLayoutSettings()">💾 Salvar Configurações</button>
    </div>
  </div>`;
}

window.previewLogo = async function(input) {
  const file = input.files?.[0];
  if (!file) return;
  const prog = document.getElementById('logo-upload-progress');
  const prev = document.getElementById('logo-preview-img');
  if (prog) { prog.style.display = 'block'; prog.textContent = 'Enviando…'; }

  try {
    const url = await uploadLogo(file, pct => {
      if (prog) prog.textContent = `Enviando… ${pct}%`;
    });
    settings._pendingLogoUrl = url;
    if (prev) { prev.src = url; }
    else {
      const box = document.querySelector('.logo-current-preview');
      if (box) box.innerHTML = `<img src="${esc(url)}" id="logo-preview-img" style="width:100%;height:100%;object-fit:contain"/>`;
    }
    if (prog) prog.textContent = '✓ Logo enviada. Clique em Salvar Configurações.';
  } catch (e) {
    if (prog) prog.textContent = '✕ Erro: ' + e.message;
    toast(e.message, 'error');
  }
};

window.saveLayoutSettings = async function() {
  const btn = document.getElementById('layout-save-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Salvando…';

  const catsRaw  = document.getElementById('s-cats')?.value || '';
  const cats     = catsRaw.split('\n').map(c => c.trim()).filter(Boolean).slice(0, 20);

  const data = {
    heroTitle:    document.getElementById('s-hero-title')?.value.trim() || '',
    heroSubtitle: document.getElementById('s-hero-sub')?.value.trim()   || '',
    waNumber:     document.getElementById('s-wa')?.value.trim()         || '',
    location:     document.getElementById('s-loc')?.value.trim()        || '',
    footerText:   document.getElementById('s-footer')?.value.trim()     || '',
    logoUrl:      settings._pendingLogoUrl || settings.logoUrl           || '',
    socialLinks: {
      instagram: document.getElementById('s-ig')?.value.trim()  || '',
      facebook:  document.getElementById('s-fb')?.value.trim()  || '',
      tiktok:    document.getElementById('s-tt')?.value.trim()  || '',
    },
    categories:   cats.length ? cats : (settings.categories || ['Joias', 'Semijoias', 'Prata', 'Bijuterias']),
  };

  try {
    await saveSettings(data, currentUser?.uid);
    settings = { ...settings, ...data };
    toast('Configurações salvas!', 'success');
  } catch (e) {
    toast('Erro: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Salvar Configurações';
  }
};

// ══════════════════════════════════════════════════════════════
//  MARKETING — Coupons & Promotions
// ══════════════════════════════════════════════════════════════
async function renderMarketing() {
  coupons = await getCoupons();
  const onSale    = products.filter(p => p.onSale && p.active);
  const featured  = products.filter(p => p.featured && p.active);

  getContent().innerHTML = `
  <h2 style="font-family:var(--font-display);font-size:24px;font-weight:600;color:var(--adm-text);margin-bottom:28px">Marketing</h2>

  <!-- Coupons -->
  <div class="form-wrap" style="margin-bottom:20px">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
      <div class="form-wrap-title" style="margin-bottom:0">🏷️ Cupons de Desconto</div>
      <button class="btn-adm-primary btn-adm-sm" onclick="showCouponForm()">＋ Novo Cupom</button>
    </div>

    <div id="coupons-list">
      ${coupons.length ? coupons.map(c => couponCard(c)).join('') : '<p style="font-size:12px;color:var(--adm-muted)">Nenhum cupom criado.</p>'}
    </div>

    <div id="coupon-form" class="hidden" style="margin-top:20px;padding-top:18px;border-top:1px solid rgba(255,255,255,.07)">
      <div class="form-wrap-title" style="font-size:14px">Novo Cupom</div>
      <div class="form-grid" style="gap:12px">
        <div>
          <label class="adm-label">Código do Cupom <span class="req">*</span></label>
          <input class="adm-input" id="c-code" maxlength="20" placeholder="EX: NADIE10" style="text-transform:uppercase"/>
        </div>
        <div>
          <label class="adm-label">Tipo <span class="req">*</span></label>
          <select class="adm-input" id="c-type">
            <option value="percent">Porcentagem (%)</option>
            <option value="fixed">Valor fixo (R$)</option>
          </select>
        </div>
        <div>
          <label class="adm-label">Desconto <span class="req">*</span></label>
          <input class="adm-input" id="c-discount" type="number" min="0.01" step="0.01" placeholder="Ex: 10 (para 10% ou R$10)"/>
        </div>
        <div>
          <label class="adm-label">Máx. usos (vazio = ilimitado)</label>
          <input class="adm-input" id="c-maxuse" type="number" min="1" placeholder="Ex: 100"/>
        </div>
        <div>
          <label class="adm-label">Expira em</label>
          <input class="adm-input" id="c-expires" type="date" min="${new Date().toISOString().slice(0,10)}"/>
        </div>
        <label class="check-wrap">
          <input type="checkbox" id="c-active" checked/>
          <label for="c-active">Cupom ativo</label>
        </label>
      </div>
      <div class="form-actions">
        <button class="btn-adm-outline" onclick="hideCouponForm()">Cancelar</button>
        <button class="btn-adm-primary" onclick="doSaveCoupon()">💾 Salvar Cupom</button>
      </div>
    </div>
  </div>

  <!-- Promotions summary -->
  <div class="form-wrap" style="margin-bottom:20px">
    <div class="form-wrap-title">🏷️ Produtos em Promoção (${onSale.length})</div>
    ${onSale.length
      ? `<p style="font-size:11.5px;color:var(--adm-muted);margin-bottom:14px">Para adicionar ou remover promoções, edite o produto na aba Produtos.</p>
         <div style="display:flex;flex-wrap:wrap;gap:8px">
           ${onSale.map(p => `<span class="badge adm-badge-rose" style="padding:5px 12px">${esc(p.name)} — ${fmt(p.salePrice!)}</span>`).join('')}
         </div>`
      : '<p style="font-size:12px;color:var(--adm-muted)">Nenhum produto em promoção.</p>'
    }
  </div>

  <!-- Featured summary -->
  <div class="form-wrap">
    <div class="form-wrap-title">★ Produtos em Destaque (${featured.length})</div>
    ${featured.length
      ? `<p style="font-size:11.5px;color:var(--adm-muted);margin-bottom:14px">Para alterar destaques, edite o produto na aba Produtos.</p>
         <div style="display:flex;flex-wrap:wrap;gap:8px">
           ${featured.map(p => `<span class="badge adm-badge-rose" style="padding:5px 12px">★ ${esc(p.name)}</span>`).join('')}
         </div>`
      : '<p style="font-size:12px;color:var(--adm-muted)">Nenhum produto em destaque.</p>'
    }
  </div>`;
}

function couponCard(c) {
  const exp     = c.expiresAt?.toDate ? c.expiresAt.toDate() : (c.expiresAt ? new Date(c.expiresAt) : null);
  const expired = exp && exp < new Date();
  const disc    = c.type === 'fixed' ? fmt(c.discount) : c.discount + '%';
  return `<div class="coupon-card">
    <div>
      <div class="coupon-code">${esc(c.code)}</div>
      <div class="coupon-detail">
        Desconto: ${disc} · Usos: ${c.usageCount||0}${c.maxUsage ? '/' + c.maxUsage : ''} · 
        ${exp ? (expired ? '⚠️ Expirado ' : 'Expira ') + exp.toLocaleDateString('pt-BR') : 'Sem validade'}
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-left:auto">
      <span class="badge ${c.active && !expired ? 'adm-badge-green' : 'adm-badge-red'}">${c.active && !expired ? 'Ativo' : 'Inativo'}</span>
      <button class="btn-danger btn-adm-sm" onclick="doDeleteCoupon('${esc(c.id)}','${esc(c.code)}')">🗑</button>
    </div>
  </div>`;
}

window.showCouponForm = function() {
  document.getElementById('coupon-form')?.classList.remove('hidden');
};
window.hideCouponForm = function() {
  document.getElementById('coupon-form')?.classList.add('hidden');
};

window.doSaveCoupon = async function() {
  const code     = document.getElementById('c-code')?.value.trim().toUpperCase();
  const type     = document.getElementById('c-type')?.value;
  const discount = parseFloat(document.getElementById('c-discount')?.value);
  const maxUsage = parseInt(document.getElementById('c-maxuse')?.value) || null;
  const expires  = document.getElementById('c-expires')?.value || null;
  const active   = document.getElementById('c-active')?.checked;

  if (!code)                { toast('Código obrigatório.', 'error'); return; }
  if (!discount || discount <= 0) { toast('Desconto inválido.', 'error'); return; }
  if (type === 'percent' && discount > 100) { toast('Desconto % não pode ser maior que 100.', 'error'); return; }

  try {
    await saveCoupon({ code, type, discount, maxUsage, expiresAt: expires, active }, currentUser?.uid);
    toast('Cupom salvo!', 'success');
    await renderMarketing();
  } catch (e) {
    toast('Erro: ' + e.message, 'error');
  }
};

window.doDeleteCoupon = async function(id, code) {
  if (!confirm(`Excluir cupom "${code}"?`)) return;
  try {
    await deleteCoupon(id, currentUser?.uid);
    toast('Cupom excluído.', 'success');
    await renderMarketing();
  } catch (e) {
    toast('Erro: ' + e.message, 'error');
  }
};

// ══════════════════════════════════════════════════════════════
//  ANALYTICS
// ══════════════════════════════════════════════════════════════
async function renderAnalytics() {
  const analytics = await getAnalytics();
  const tv   = analytics.topByViews.slice(0, 10);
  const to   = analytics.topByOrders.slice(0, 10);
  const maxV = Math.max(...tv.map(p => p.views||0), 1);
  const maxO = Math.max(...to.map(p => p.orders||0), 1);

  const withName = list => list.map(stat => ({
    ...stat,
    name: products.find(p => p.id === stat.id)?.name || 'Produto removido'
  }));

  getContent().innerHTML = `
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:28px;flex-wrap:wrap;gap:10px">
    <h2 style="font-family:var(--font-display);font-size:24px;font-weight:600;color:var(--adm-text)">Analytics</h2>
    <button class="btn-adm-outline btn-adm-sm" onclick="confirmResetAnalytics()">🔄 Zerar dados</button>
  </div>

  <div class="stats-grid" style="margin-bottom:28px">
    ${statCard('👁️', 'Total de Visualizações', analytics.global.totalViews||0, 'acumulado')}
    ${statCard('🛒', 'Total de Pedidos WA',    analytics.global.totalOrders||0,'acumulado')}
    ${statCard('📦', 'Produtos Rastreados',    tv.length, 'com ao menos 1 view')}
    ${statCard('⚡', 'Taxa de Pedido',
      tv.length && analytics.global.totalViews
        ? ((analytics.global.totalOrders / analytics.global.totalViews) * 100).toFixed(1) + '%'
        : '0%', 'pedidos / visualizações')}
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
    <div class="chart-card">
      <div class="chart-card-title">Top 10 — Visualizações</div>
      <div class="chart-card-sub">Produtos mais vistos pelos clientes</div>
      ${withName(tv).map((p,i) => barRow(i+1, p.name, p.views||0, maxV, '')).join('') || '<p style="font-size:12px;color:var(--adm-muted)">Sem dados.</p>'}
    </div>
    <div class="chart-card">
      <div class="chart-card-title">Top 10 — Pedidos</div>
      <div class="chart-card-sub">Mais pedidos via WhatsApp</div>
      ${withName(to).map((p,i) => barRow(i+1, p.name, p.orders||0, maxO, 'bar-fill-views')).join('') || '<p style="font-size:12px;color:var(--adm-muted)">Sem dados.</p>'}
    </div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
//  AUDIT LOG
// ══════════════════════════════════════════════════════════════
async function renderAuditLog() {
  const logs = await getAuditLog(100);

  const actionLabels = {
    create_product:    '➕ Produto criado',
    update_product:    '✏️ Produto editado',
    delete_product:    '🗑️ Produto excluído',
    update_settings:   '⚙️ Configurações salvas',
    save_coupon:       '🏷️ Cupom salvo',
    delete_coupon:     '🗑️ Cupom excluído',
    reset_analytics:   '🔄 Analytics zerado',
    restore_backup:    '♻️ Backup restaurado',
    create_backup:     '⬇️ Backup exportado',
  };

  getContent().innerHTML = `
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:28px">
    <h2 style="font-family:var(--font-display);font-size:24px;font-weight:600;color:var(--adm-text)">Histórico de Alterações</h2>
    <span style="font-size:10px;color:var(--adm-muted)">${logs.length} registros</span>
  </div>
  <div class="form-wrap" style="padding:0">
    ${logs.length ? logs.map(l => {
      const ts = l.timestamp?.toDate ? l.timestamp.toDate() : new Date();
      const d  = ts.toLocaleDateString('pt-BR');
      const t  = ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      let details = '';
      try { details = JSON.parse(l.details || '{}'); } catch(e) {}
      const detailStr = typeof details === 'object'
        ? Object.entries(details).map(([k,v]) => `<span class="audit-field">${k}</span>: ${esc(String(v).slice(0,60))}`).join(' · ')
        : esc(String(details));
      return `<div class="audit-item">
        <div class="audit-time">${d}<br/>${t}</div>
        <div class="audit-text">
          <strong>${actionLabels[l.action] || esc(l.action)}</strong>
          ${detailStr ? `<br/><span style="font-size:10.5px;color:var(--adm-muted)">${detailStr}</span>` : ''}
        </div>
      </div>`;
    }).join('') : '<div style="padding:32px;text-align:center;color:var(--adm-muted);font-size:13px">Nenhum registro ainda.</div>'}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
//  BACKUP
// ══════════════════════════════════════════════════════════════
window.doExportBackup = async function() {
  try {
    toast('Gerando backup…', 'info');
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `nadie-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Backup exportado com sucesso!', 'success');
  } catch (e) {
    toast('Erro ao exportar: ' + e.message, 'error');
  }
};

window.doImportBackup = async function(input) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data.version || !data.products) {
      toast('Arquivo de backup inválido.', 'error'); return;
    }
    if (!confirm(`Restaurar ${data.products.length} produtos do backup de ${data.exportedAt?.slice(0,10)}?\n\nIsso NÃO apaga produtos existentes.`)) return;
    const count = await restoreProductsFromBackup(data, currentUser?.uid);
    toast(`${count} produtos restaurados!`, 'success');
    adminNav('products');
  } catch (e) {
    toast('Erro ao importar: ' + e.message, 'error');
  }
};

// ── Toast ──────────────────────────────────────────────────────
window.toast = function(msg, type = 'info') {
  const icons = { success: '✓', error: '✕', info: '✦' };
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]||'✦'}</span>${esc(msg)}`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0'; el.style.transform = 'translateX(40px)';
    el.style.transition = 'all .3s';
    setTimeout(() => el.remove(), 300);
  }, 3800);
};
