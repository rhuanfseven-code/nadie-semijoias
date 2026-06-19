// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Firebase Storage Upload
//  assets/js/storage.js · v2.0
// ═══════════════════════════════════════════════════════════════

import { storage } from './firebase-config.js';
import {
  ref, uploadBytesResumable, getDownloadURL, deleteObject
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

const MAX_SIZE_MB  = 5;
const MAX_IMAGES   = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * Upload a single image file, with progress callback
 * @param {File} file
 * @param {string} path - Storage path prefix (e.g. 'products/PROD_ID')
 * @param {function} onProgress - (percent: number) => void
 * @returns {Promise<string>} download URL
 */
export async function uploadImage(file, path, onProgress = null) {
  // Validate
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error(`Tipo de arquivo inválido: ${file.type}. Use JPG, PNG ou WEBP.`);
  }
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    throw new Error(`Arquivo muito grande (${(file.size/1024/1024).toFixed(1)}MB). Máximo: ${MAX_SIZE_MB}MB.`);
  }

  // Sanitize filename
  const ext      = file.name.split('.').pop().toLowerCase();
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const fullPath = `${path}/${safeName}`;

  const storageRef = ref(storage, fullPath);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type,
    cacheControl: 'public,max-age=31536000',
  });

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      snapshot => {
        const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        if (onProgress) onProgress(pct);
      },
      err => {
        console.error('[storage] upload error:', err);
        reject(new Error('Falha no upload. Verifique sua conexão.'));
      },
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

/**
 * Upload multiple product images
 * @param {File[]} files
 * @param {string} productId
 * @param {function} onProgress - (index, percent) => void
 * @returns {Promise<string[]>} array of download URLs
 */
export async function uploadProductImages(files, productId, onProgress = null) {
  if (files.length > MAX_IMAGES) {
    throw new Error(`Máximo de ${MAX_IMAGES} imagens por produto.`);
  }
  const urls = [];
  for (let i = 0; i < files.length; i++) {
    const url = await uploadImage(
      files[i],
      `products/${productId}`,
      pct => { if (onProgress) onProgress(i, pct); }
    );
    urls.push(url);
  }
  return urls;
}

/**
 * Upload logo image
 * @param {File} file
 * @param {function} onProgress
 * @returns {Promise<string>} URL
 */
export async function uploadLogo(file, onProgress = null) {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Logo muito grande. Máximo: 2MB.');
  }
  return uploadImage(file, 'logos', onProgress);
}

/**
 * Upload banner image
 * @param {File} file
 * @param {function} onProgress
 * @returns {Promise<string>} URL
 */
export async function uploadBanner(file, onProgress = null) {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Banner muito grande. Máximo: 8MB.');
  }
  return uploadImage(file, 'banners', onProgress);
}

/**
 * Delete an image from Storage by URL
 * @param {string} url - Full download URL
 */
export async function deleteImage(url) {
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
  } catch (err) {
    // Non-critical if file already removed
    console.warn('[storage] deleteImage (non-critical):', err.code);
  }
}

/**
 * Create a thumbnail preview from a File object (client-side only)
 * @param {File} file
 * @param {number} maxDim - Max width/height in px
 * @returns {Promise<string>} data URL
 */
export function createPreview(file, maxDim = 200) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Não é uma imagem'));
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio); h = Math.round(h * ratio);
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
