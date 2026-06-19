// ═══════════════════════════════════════════════════════════════
//  NADIÈ SEMIJOIAS — Firebase Configuration
//  assets/js/firebase-config.js · v2.0
//
//  INSTRUÇÕES:
//  1. Acesse https://console.firebase.google.com
//  2. Crie um projeto chamado "nadiesite"
//  3. Adicione um app Web
//  4. Copie as credenciais e substitua abaixo
//  5. Ative Authentication > Email/Password
//  6. Crie o banco Firestore em modo produção
//  7. Ative o Firebase Storage
// ═══════════════════════════════════════════════════════════════

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth }       from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getFirestore }  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getStorage }    from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

// ── ⚠️  SUBSTITUA ESTAS CREDENCIAIS PELAS SUAS ────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyC_a-avKKcVX4fDET8C6MuCk_BPc0q24nc",
  authDomain:        "nadiesite.firebaseapp.com",
  projectId:         "nadiesite",
  storageBucket:     "nadiesite.appspot.com",
  messagingSenderId: "329424886228",
  appId:             "1:329424886228:web:e8178021d59bd6b1c39e41"
};
// ──────────────────────────────────────────────────────────────

const app     = initializeApp(firebaseConfig);
const auth    = getAuth(app);
const db      = getFirestore(app);
const storage = getStorage(app);

export { app, auth, db, storage };
