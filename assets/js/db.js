// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Firestore Database Layer
//  assets/js/db.js · v2.0
// ═══════════════════════════════════════════════════════════════

import { db } from './firebase-config.js';
import {
  collection, doc, getDoc, getDocs, addDoc, updateDoc,
  deleteDoc, setDoc, query, where, orderBy, limit,
  onSnapshot, serverTimestamp, increment, writeBatch,
  getCountFromServer
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// ── Collections ────────────────────────────────────────────────
const COL = {
  products:      'products',
  settings:      'settings',
  analytics:     'analytics',
  productStats:  'product_stats',
  coupons:       'coupons',
  auditLog:      'audit_log',
};

// ══════════════════════════════════════════════════════════════
//  PRODUCTS
// ══════════════════════════════════════════════════════════════

/**
 * Fetch all active products (public)
 */
export async function getProducts({ categoryFilter = null, featuredOnly = false } = {}) {
  try {
    let q = query(
      collection(db, COL.products),
      where('active', '==', true),
      orderBy('createdAt', 'desc')
    );
    if (categoryFilter && categoryFilter !== 'Todas') {
      q = query(q, where('category', '==', categoryFilter));
    }
    if (featuredOnly) {
      q = query(q, where('featured', '==', true));
    }
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('[db] getProducts error:', err);
    return [];
  }
}

/**
 * Fetch all products including inactive (admin only)
 */
export async function getAllProducts() {
  try {
    const snap = await getDocs(
      query(collection(db, COL.products), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('[db] getAllProducts error:', err);
    return [];
  }
}

/**
 * Get single product by ID
 */
export async function getProduct(id) {
  try {
    const snap = await getDoc(doc(db, COL.products, id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (err) {
    console.error('[db] getProduct error:', err);
    return null;
  }
}

/**
 * Add a new product (admin only)
 */
export async function addProduct(data, userId) {
  try {
    // Validate required fields
    if (!data.name || !data.code || !data.price || !data.category) {
      throw new Error('Campos obrigatórios ausentes');
    }
    // Check for duplicate code
    const existingSnap = await getDocs(
      query(collection(db, COL.products), where('code', '==', data.code.toUpperCase()))
    );
    if (!existingSnap.empty) {
      throw new Error(`Código ${data.code} já existe`);
    }
    const payload = {
      name:          sanitize(data.name),
      code:          data.code.toUpperCase().trim(),
      category:      sanitize(data.category),
      price:         parseFloat(data.price),
      salePrice:     data.salePrice ? parseFloat(data.salePrice) : null,
      onSale:        !!data.onSale && !!data.salePrice,
      stock:         parseInt(data.stock) || 0,
      description:   sanitize(data.description || ''),
      featured:      !!data.featured,
      active:        true,
      images:        Array.isArray(data.images) ? data.images : [],
      thumbnail:     data.thumbnail || (data.images?.[0] || ''),
      sku:           data.sku ? sanitize(data.sku) : '',
      tags:          Array.isArray(data.tags) ? data.tags : [],
      views:         0,
      orders:        0,
      createdAt:     serverTimestamp(),
      updatedAt:     serverTimestamp(),
    };
    const ref = await addDoc(collection(db, COL.products), payload);
    await logAudit('create_product', { name: data.name, code: data.code }, userId);
    return ref.id;
  } catch (err) {
    console.error('[db] addProduct error:', err);
    throw err;
  }
}

/**
 * Update an existing product (admin only)
 */
export async function updateProduct(id, data, userId) {
  try {
    const oldSnap = await getDoc(doc(db, COL.products, id));
    if (!oldSnap.exists()) throw new Error('Produto não encontrado');

    // Check code uniqueness if changed
    const oldCode = oldSnap.data().code;
    if (data.code && data.code.toUpperCase() !== oldCode) {
      const existingSnap = await getDocs(
        query(collection(db, COL.products), where('code', '==', data.code.toUpperCase()))
      );
      if (!existingSnap.empty) throw new Error(`Código ${data.code} já existe`);
    }

    const payload = {
      updatedAt: serverTimestamp(),
    };
    if (data.name        != null) payload.name        = sanitize(data.name);
    if (data.code        != null) payload.code        = data.code.toUpperCase().trim();
    if (data.category    != null) payload.category    = sanitize(data.category);
    if (data.price       != null) payload.price       = parseFloat(data.price);
    if (data.salePrice   != null) payload.salePrice   = data.salePrice ? parseFloat(data.salePrice) : null;
    if (data.onSale      != null) payload.onSale      = !!data.onSale;
    if (data.stock       != null) payload.stock       = parseInt(data.stock) || 0;
    if (data.description != null) payload.description = sanitize(data.description);
    if (data.featured    != null) payload.featured    = !!data.featured;
    if (data.active      != null) payload.active      = !!data.active;
    if (data.images      != null) payload.images      = Array.isArray(data.images) ? data.images : [];
    if (data.thumbnail   != null) payload.thumbnail   = data.thumbnail;
    if (data.sku         != null) payload.sku         = sanitize(data.sku);
    if (data.tags        != null) payload.tags        = Array.isArray(data.tags) ? data.tags : [];

    await updateDoc(doc(db, COL.products, id), payload);
    await logAudit('update_product', { id, changes: Object.keys(payload) }, userId);
    return true;
  } catch (err) {
    console.error('[db] updateProduct error:', err);
    throw err;
  }
}

/**
 * Soft-delete product (set active=false) or hard delete
 */
export async function deleteProduct(id, userId, hard = false) {
  try {
    if (hard) {
      await deleteDoc(doc(db, COL.products, id));
    } else {
      await updateDoc(doc(db, COL.products, id), {
        active: false, updatedAt: serverTimestamp()
      });
    }
    await logAudit('delete_product', { id, hard }, userId);
    return true;
  } catch (err) {
    console.error('[db] deleteProduct error:', err);
    throw err;
  }
}

/**
 * Real-time subscription to products (for admin list)
 */
export function subscribeProducts(callback) {
  const q = query(collection(db, COL.products), orderBy('createdAt', 'desc'));
  return onSnapshot(q, snap => {
    const products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(products);
  }, err => {
    console.error('[db] subscribeProducts error:', err);
  });
}

// ══════════════════════════════════════════════════════════════
//  SETTINGS
// ══════════════════════════════════════════════════════════════

const SETTINGS_DOC = 'siteConfig';

export async function getSettings() {
  try {
    const snap = await getDoc(doc(db, COL.settings, SETTINGS_DOC));
    if (!snap.exists()) return getDefaultSettings();
    return { ...getDefaultSettings(), ...snap.data() };
  } catch (err) {
    console.error('[db] getSettings error:', err);
    return getDefaultSettings();
  }
}

export async function saveSettings(data, userId) {
  try {
    const payload = {
      waNumber:     sanitize(data.waNumber || ''),
      location:     sanitize(data.location || ''),
      logoUrl:      data.logoUrl || '',
      bannerUrl:    data.bannerUrl || '',
      footerText:   sanitize(data.footerText || ''),
      heroTitle:    sanitize(data.heroTitle || ''),
      heroSubtitle: sanitize(data.heroSubtitle || ''),
      primaryColor: /^#[0-9a-f]{6}$/i.test(data.primaryColor) ? data.primaryColor : '#A6724E',
      socialLinks: {
        instagram: sanitize(data.socialLinks?.instagram || ''),
        facebook:  sanitize(data.socialLinks?.facebook  || ''),
        tiktok:    sanitize(data.socialLinks?.tiktok    || ''),
      },
      categories:  Array.isArray(data.categories) ? data.categories.map(sanitize) : getDefaultSettings().categories,
      updatedAt:   serverTimestamp(),
    };
    await setDoc(doc(db, COL.settings, SETTINGS_DOC), payload, { merge: true });
    await logAudit('update_settings', { fields: Object.keys(payload) }, userId);
    return true;
  } catch (err) {
    console.error('[db] saveSettings error:', err);
    throw err;
  }
}

export function subscribeSettings(callback) {
  return onSnapshot(doc(db, COL.settings, SETTINGS_DOC), snap => {
    callback(snap.exists() ? { ...getDefaultSettings(), ...snap.data() } : getDefaultSettings());
  });
}

function getDefaultSettings() {
  return {
    waNumber:     '5565984640818',
    location:     'Atendimento em Cuiabá &amp; Várzea Grande',
    logoUrl:      '',
    bannerUrl:    '',
    footerText:   '© 2025 Nadiè Semijoias. Todos os direitos reservados.',
    heroTitle:    'Joias que contam sua história',
    heroSubtitle: 'Semijoias, prata 925 e bijuterias selecionadas com cuidado. Peças únicas para cada momento da sua vida.',
    primaryColor: '#A6724E',
    socialLinks:  { instagram: '', facebook: '', tiktok: '' },
    categories:   ['Joias', 'Semijoias', 'Prata', 'Bijuterias'],
  };
}

// ══════════════════════════════════════════════════════════════
//  ANALYTICS
// ══════════════════════════════════════════════════════════════

export async function trackProductView(productId) {
  try {
    const ref = doc(db, COL.productStats, productId);
    await setDoc(ref, {
      views: increment(1),
      updatedAt: serverTimestamp()
    }, { merge: true });
    // Also increment global counter
    await setDoc(doc(db, COL.analytics, 'global'), {
      totalViews: increment(1)
    }, { merge: true });
  } catch (err) {
    console.error('[db] trackProductView error (non-critical):', err);
  }
}

export async function trackProductOrder(productId) {
  try {
    const ref = doc(db, COL.productStats, productId);
    await setDoc(ref, {
      orders: increment(1),
      updatedAt: serverTimestamp()
    }, { merge: true });
    await setDoc(doc(db, COL.analytics, 'global'), {
      totalOrders: increment(1)
    }, { merge: true });
  } catch (err) {
    console.error('[db] trackProductOrder error (non-critical):', err);
  }
}

export async function getAnalytics() {
  try {
    const [globalSnap, statsSnap] = await Promise.all([
      getDoc(doc(db, COL.analytics, 'global')),
      getDocs(query(collection(db, COL.productStats), orderBy('views', 'desc'), limit(20)))
    ]);
    return {
      global: globalSnap.exists() ? globalSnap.data() : { totalViews: 0, totalOrders: 0 },
      topByViews:  statsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
      topByOrders: [...statsSnap.docs.map(d => ({ id: d.id, ...d.data() }))].sort((a,b) => (b.orders||0) - (a.orders||0)).slice(0, 10),
    };
  } catch (err) {
    console.error('[db] getAnalytics error:', err);
    return { global: { totalViews: 0, totalOrders: 0 }, topByViews: [], topByOrders: [] };
  }
}

export async function resetAnalytics(userId) {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COL.analytics, 'global'), { totalViews: 0, totalOrders: 0 });
    const statsSnap = await getDocs(collection(db, COL.productStats));
    statsSnap.forEach(d => batch.delete(d.ref));
    await batch.commit();
    await logAudit('reset_analytics', {}, userId);
  } catch (err) {
    console.error('[db] resetAnalytics error:', err);
    throw err;
  }
}

// ══════════════════════════════════════════════════════════════
//  COUPONS
// ══════════════════════════════════════════════════════════════

export async function getCoupons() {
  try {
    const snap = await getDocs(collection(db, COL.coupons));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('[db] getCoupons error:', err);
    return [];
  }
}

export async function validateCoupon(code) {
  try {
    const snap = await getDocs(
      query(collection(db, COL.coupons),
        where('code', '==', code.toUpperCase().trim()),
        where('active', '==', true),
        limit(1)
      )
    );
    if (snap.empty) return { valid: false, reason: 'Cupom inválido ou expirado.' };
    const coupon = { id: snap.docs[0].id, ...snap.docs[0].data() };
    if (coupon.expiresAt && coupon.expiresAt.toDate() < new Date()) {
      return { valid: false, reason: 'Cupom expirado.' };
    }
    if (coupon.maxUsage != null && coupon.usageCount >= coupon.maxUsage) {
      return { valid: false, reason: 'Limite de usos atingido.' };
    }
    return { valid: true, coupon };
  } catch (err) {
    console.error('[db] validateCoupon error:', err);
    return { valid: false, reason: 'Erro ao validar cupom.' };
  }
}

export async function saveCoupon(data, userId, id = null) {
  try {
    const payload = {
      code:       data.code.toUpperCase().trim(),
      discount:   parseFloat(data.discount),
      type:       data.type === 'fixed' ? 'fixed' : 'percent',
      active:     data.active !== false,
      usageCount: data.usageCount || 0,
      maxUsage:   data.maxUsage ? parseInt(data.maxUsage) : null,
      expiresAt:  data.expiresAt ? new Date(data.expiresAt) : null,
      updatedAt:  serverTimestamp(),
    };
    if (id) {
      await updateDoc(doc(db, COL.coupons, id), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await addDoc(collection(db, COL.coupons), payload);
    }
    await logAudit('save_coupon', { code: payload.code }, userId);
  } catch (err) {
    console.error('[db] saveCoupon error:', err);
    throw err;
  }
}

export async function deleteCoupon(id, userId) {
  try {
    await deleteDoc(doc(db, COL.coupons, id));
    await logAudit('delete_coupon', { id }, userId);
  } catch (err) {
    console.error('[db] deleteCoupon error:', err);
    throw err;
  }
}

// ══════════════════════════════════════════════════════════════
//  AUDIT LOG
// ══════════════════════════════════════════════════════════════

export async function logAudit(action, details, userId) {
  try {
    await addDoc(collection(db, COL.auditLog), {
      action,
      details: JSON.stringify(details),
      userId:  userId || 'system',
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    // Non-critical: don't throw
    console.warn('[db] logAudit failed (non-critical):', err);
  }
}

export async function getAuditLog(limitCount = 50) {
  try {
    const snap = await getDocs(
      query(collection(db, COL.auditLog), orderBy('timestamp', 'desc'), limit(limitCount))
    );
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('[db] getAuditLog error:', err);
    return [];
  }
}

// ══════════════════════════════════════════════════════════════
//  BACKUP & RESTORE
// ══════════════════════════════════════════════════════════════

/**
 * Export all data as JSON for download
 */
export async function exportBackup() {
  try {
    const [products, settings, coupons] = await Promise.all([
      getAllProducts(),
      getSettings(),
      getCoupons(),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      version:    2,
      products,
      settings,
      coupons,
    };
  } catch (err) {
    console.error('[db] exportBackup error:', err);
    throw err;
  }
}

/**
 * Restore products from backup JSON
 * Only restores products (not settings/coupons) to be safe
 */
export async function restoreProductsFromBackup(backupData, userId) {
  try {
    if (!backupData?.products || !Array.isArray(backupData.products)) {
      throw new Error('Formato de backup inválido');
    }
    const batch = writeBatch(db);
    let count = 0;
    for (const p of backupData.products) {
      if (!p.name || !p.code) continue;
      const ref = doc(collection(db, COL.products));
      batch.set(ref, {
        ...p,
        id: undefined, // let Firestore generate
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        active: true,
      });
      count++;
    }
    await batch.commit();
    await logAudit('restore_backup', { count }, userId);
    return count;
  } catch (err) {
    console.error('[db] restoreProductsFromBackup error:', err);
    throw err;
  }
}

// ══════════════════════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════════════════════

/**
 * Sanitize string input — strip dangerous characters
 */
function sanitize(str) {
  if (!str) return '';
  return String(str)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, 2000);
}

/**
 * HTML escape for display
 */
export function esc(s) {
  if (!s) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format currency
 */
export function fmt(v) {
  return 'R$ ' + Number(v).toFixed(2).replace('.', ',');
}
