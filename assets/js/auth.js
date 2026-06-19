// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Authentication Module
//  assets/js/auth.js · v2.0
// ═══════════════════════════════════════════════════════════════

import { auth } from './firebase-config.js';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

let _currentUser = null;
let _authReady    = false;
const _listeners  = [];

// ── Initialize auth state listener ────────────────────────────
onAuthStateChanged(auth, user => {
  _currentUser = user;
  _authReady   = true;
  _listeners.forEach(fn => fn(user));
});

/**
 * Wait for auth state to be determined
 */
export function waitForAuth() {
  return new Promise(resolve => {
    if (_authReady) { resolve(_currentUser); return; }
    const unsub = onAuthStateChanged(auth, user => {
      unsub();
      resolve(user);
    });
  });
}

/**
 * Add auth state change listener
 */
export function onAuthChange(fn) {
  _listeners.push(fn);
  if (_authReady) fn(_currentUser);
  return () => {
    const i = _listeners.indexOf(fn);
    if (i >= 0) _listeners.splice(i, 1);
  };
}

/**
 * Get current user (may be null)
 */
export function getCurrentUser() {
  return _currentUser;
}

/**
 * Sign in with email + password
 * Returns { user } on success or throws with friendly message
 */
export async function login(email, password) {
  try {
    if (!email || !password) throw new Error('E-mail e senha são obrigatórios.');
    // Basic sanitization
    const cleanEmail = email.trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('E-mail inválido.');
    }
    if (password.length < 6) throw new Error('Senha deve ter pelo menos 6 caracteres.');

    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return { user: cred.user };
  } catch (err) {
    throw new Error(friendlyError(err.code));
  }
}

/**
 * Sign out current user
 */
export async function logout() {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('[auth] logout error:', err);
  }
}

/**
 * Change password (requires re-authentication)
 */
export async function changePassword(currentPassword, newPassword) {
  const user = _currentUser;
  if (!user) throw new Error('Não autenticado.');
  if (newPassword.length < 6) throw new Error('Nova senha deve ter pelo menos 6 caracteres.');

  try {
    // Re-authenticate first
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err) {
    throw new Error(friendlyError(err.code));
  }
}

/**
 * Send password reset email
 */
export async function resetPassword(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  } catch (err) {
    throw new Error(friendlyError(err.code));
  }
}

/**
 * Guard: redirect to login if not authenticated
 * For use on admin pages
 */
export async function requireAuth(redirectUrl = '/') {
  const user = await waitForAuth();
  if (!user) {
    window.location.href = redirectUrl;
    return null;
  }
  return user;
}

// ── Error mapping ──────────────────────────────────────────────
function friendlyError(code) {
  const map = {
    'auth/invalid-email':          'E-mail inválido.',
    'auth/user-not-found':         'E-mail ou senha incorretos.',
    'auth/wrong-password':         'E-mail ou senha incorretos.',
    'auth/invalid-credential':     'E-mail ou senha incorretos.',
    'auth/too-many-requests':      'Muitas tentativas. Tente novamente em alguns minutos.',
    'auth/user-disabled':          'Conta desativada. Contate o suporte.',
    'auth/network-request-failed': 'Sem conexão. Verifique sua internet.',
    'auth/requires-recent-login':  'Por segurança, faça login novamente antes de alterar a senha.',
    'auth/weak-password':          'Senha muito fraca. Use ao menos 6 caracteres.',
    'auth/email-already-in-use':   'Este e-mail já está em uso.',
  };
  return map[code] || 'Erro de autenticação. Tente novamente.';
}
