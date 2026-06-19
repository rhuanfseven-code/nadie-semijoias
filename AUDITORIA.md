# 🔍 RELATÓRIO DE AUDITORIA — Nadiè Semijoias
**Data:** Junho 2025 | **Versão analisada:** nadie-semijoias.html (v4, arquivo único)

---

## 1. PROBLEMAS CRÍTICOS ENCONTRADOS

### 🔴 SEGURANÇA — GRAVIDADE MÁXIMA

| # | Problema | Localização | Risco |
|---|----------|-------------|-------|
| S-01 | **Senha em texto puro no HTML** | Linha 1008: `DEFAULT_PASS='nadie2025'` | Qualquer pessoa pode ver a senha abrindo o código-fonte (F12) |
| S-02 | **Credenciais mutáveis em variáveis JS** | Linha 1010: `let ADMIN_EMAIL, ADMIN_PASS` | Pode ser alterado pelo console do navegador — `ADMIN_PASS = '123'` bypassa o login |
| S-03 | **Auth 100% client-side** | Função `doLogin()` linha 1371 | Não há verificação no servidor. Qualquer JS injection quebra a autenticação |
| S-04 | **Senha armazenada no localStorage** | Linha 1011: `settings.adminPass` salvo em `nadie_settings_v1` | Visível em `Application > LocalStorage` do DevTools |
| S-05 | **Sem proteção de rotas** | Função `showAdminLogin()` | O painel pode ser acessado via console: `document.getElementById('admin-panel').style.display='block'` |
| S-06 | **Imagens base64 no localStorage** | Função `processFiles()` linha 1503 | Imagens de produtos salvas como Data URL no localStorage (limite de 5MB por domínio) |
| S-07 | **XSS parcial** | Vários innerHTML sem sanitização completa | Dados de settings são aplicados direto ao DOM sem escaping |
| S-08 | **Logo armazenada como base64 no localStorage** | Linha 1101: `settings.logoSrc=src` | Ocupa espaço do localStorage, corrompe facilmente |

---

### 🟠 DADOS E PERSISTÊNCIA — GRAVIDADE ALTA

| # | Problema | Impacto |
|---|----------|---------|
| D-01 | **Todos os produtos no localStorage** | Limpar histórico do navegador = perder TUDO. Trocar de dispositivo = perder TUDO |
| D-02 | **Configurações no localStorage** | Mudança de browser/dispositivo reinicia as configurações para o padrão |
| D-03 | **Analytics no localStorage** | Estatísticas são por dispositivo, não refletem tráfego real |
| D-04 | **Imagens como Data URL** | Cada imagem de ~500KB vira ~700KB em base64. 5 produtos com fotos = localStorage lotado e corrompido |
| D-05 | **Sem backup** | Não há mecanismo de exportação ou recuperação |
| D-06 | **Dados demo hardcoded** | Produtos de demonstração sempre reaparecem se localStorage for limpo |
| D-07 | **Sem transações** | Salvar falha silenciosamente quando localStorage está cheio |
| D-08 | **Sem versionamento de schema** | Mudanças na estrutura de dados quebram dados antigos |

---

### 🟡 BUGS FUNCIONAIS

| # | Bug | Descrição |
|---|-----|-----------|
| B-01 | **Logo não exibe** | `img src=""` em todas as instâncias. `LOGO_SRC` não está definido no código |
| B-02 | **Emoji não é imagem real** | Sistema usa emojis como "imagens" de produtos — inadequado para e-commerce profissional |
| B-03 | **Duplicação de footers** | Footer duplicado em cada seção (home, catalog, featured, about) — 4 footers idênticos |
| B-04 | **Analytics não rastreia views reais** | `trackView()` existe mas nunca é chamado na função `openProduct()` |
| B-05 | **Filtro de categorias fixo** | Categorias hardcoded no HTML — adicionar nova categoria no admin não atualiza os filtros |
| B-06 | **Código duplicado não validado** | Validação de código duplicado só funciona em novos produtos, não em edições |
| B-07 | **Imagens não persistem corretamente** | `uploadedImages` salvas como base64 no localStorage quebra com >3 fotos |
| B-08 | **`adminShowView` com lógica redundante** | Views definidas duas vezes dentro da função (linhas 1389-1400) |
| B-09 | **LOGO_SRC undefined** | Constante `LOGO_SRC` usada em `applySettingsToSite()` nunca foi declarada |
| B-10 | **Maskphone incompleto** | Máscara de telefone não valida número mínimo de dígitos |
| B-11 | **Settings não refletem no site ao salvar** | `updateWaLinks()` não atualiza o botão flutuante de WhatsApp corretamente |
| B-12 | **Sem loading state** | Nenhum feedback visual durante operações (não há operações assíncronas no modelo atual) |

---

### 🔵 ARQUITETURA E QUALIDADE

| # | Problema | Descrição |
|---|----------|-----------|
| A-01 | **Arquivo único de 1548 linhas** | HTML + CSS + JS tudo misturado, impossível de manter em equipe |
| A-02 | **CSS inline misturado** | Estilos inline e em `<style>` misturados, conflitos de especificidade |
| A-03 | **Sem módulos JS** | Todas as funções em escopo global — risco de colisões e impossível de testar |
| A-04 | **Templates duplicados** | `cardHTML()` duplicado em 3 lugares com lógica ligeiramente diferente |
| A-05 | **Sem gestão de estado** | Estado da aplicação distribuído em 6 variáveis globais soltas |
| A-06 | **Sem tratamento de erros** | `try/catch` vazio em todas as operações de localStorage |
| A-07 | **Performance** | Todos os produtos renderizados de uma vez — sem paginação ou virtualização |
| A-08 | **Sem SEO** | Single-page app sem meta tags, sem sitemap, sem URLs limpas |
| A-09 | **Sem PWA** | Sem manifest, sem service worker, não instalável |
| A-10 | **Acessibilidade** | Poucos `aria-label`, modais sem focus trap, navegação por teclado limitada |

---

## 2. ARQUITETURA RECOMENDADA

```
CAMADAS DO SISTEMA

┌─────────────────────────────────────────────┐
│              FRONTEND (Netlify)              │
│  ┌─────────────┐  ┌────────────────────┐   │
│  │  Site       │  │  Admin Panel       │   │
│  │  Público    │  │  /admin/index.html │   │
│  │  index.html │  │  Rota protegida    │   │
│  └──────┬──────┘  └────────┬───────────┘   │
└─────────┼───────────────────┼───────────────┘
          │                   │
          ▼                   ▼
┌─────────────────────────────────────────────┐
│              FIREBASE SERVICES              │
│                                             │
│  ┌──────────────┐  ┌──────────────────────┐│
│  │ Auth         │  │ Firestore            ││
│  │ Email/Pass   │  │ /products            ││
│  │ Session JWT  │  │ /settings            ││
│  └──────────────┘  │ /analytics           ││
│                    │ /coupons             ││
│  ┌──────────────┐  │ /audit_log           ││
│  │ Storage      │  └──────────────────────┘│
│  │ /logos/      │                          │
│  │ /products/   │  ┌──────────────────────┐│
│  │ /banners/    │  │ Security Rules       ││
│  └──────────────┘  │ - Read: public       ││
│                    │ - Write: auth only   ││
│                    └──────────────────────┘│
└─────────────────────────────────────────────┘
```

---

## 3. ESTRUTURA DE PASTAS FINAL

```
nadie-semijoias/
│
├── index.html                    ← Site público principal
├── admin/
│   └── index.html                ← Painel admin (rota separada)
│
├── assets/
│   ├── css/
│   │   ├── tokens.css            ← Variáveis CSS (cores, tipografia)
│   │   ├── base.css              ← Reset, utilitários, animações
│   │   ├── components.css        ← Botões, badges, modais, toasts
│   │   ├── site.css              ← Estilos do site público
│   │   └── admin.css             ← Estilos do painel admin
│   │
│   ├── js/
│   │   ├── firebase-config.js    ← Configuração Firebase
│   │   ├── auth.js               ← Autenticação e sessão
│   │   ├── db.js                 ← CRUD Firestore (products, settings)
│   │   ├── storage.js            ← Upload Firebase Storage
│   │   ├── analytics.js          ← Rastreamento de eventos
│   │   ├── site.js               ← Lógica do site público
│   │   └── admin.js              ← Lógica do painel admin
│   │
│   └── img/
│       └── placeholder.svg
│
├── firebase/
│   ├── firestore.rules           ← Regras de segurança Firestore
│   ├── storage.rules             ← Regras de segurança Storage
│   └── firestore.indexes.json    ← Índices compostos
│
├── netlify.toml                  ← Configuração de deploy
├── _redirects                    ← Redirecionamentos Netlify
└── CHECKLIST.md                  ← Checklists de implantação
```

---

## 4. SCHEMA FIRESTORE

```
/products/{productId}
  - id: string (auto)
  - name: string
  - code: string (unique)
  - category: string
  - price: number
  - stock: number
  - description: string
  - featured: boolean
  - onSale: boolean
  - salePrice: number | null
  - images: string[] (Storage URLs)
  - thumbnail: string (Storage URL)
  - sku: string
  - views: number
  - orders: number
  - createdAt: timestamp
  - updatedAt: timestamp
  - active: boolean

/settings/{siteConfig}
  - logoUrl: string
  - bannerUrl: string
  - waNumber: string
  - location: string
  - footerText: string
  - primaryColor: string
  - socialLinks: { instagram, facebook, tiktok }
  - heroTitle: string
  - heroSubtitle: string
  - categories: string[]
  - updatedAt: timestamp

/coupons/{couponId}
  - code: string
  - discount: number
  - type: 'percent' | 'fixed'
  - active: boolean
  - usageCount: number
  - maxUsage: number | null
  - expiresAt: timestamp | null

/analytics/global
  - totalViews: number
  - totalOrders: number
  - topProducts: map

/audit_log/{logId}
  - action: string
  - field: string
  - oldValue: any
  - newValue: any
  - userId: string
  - timestamp: timestamp
```
