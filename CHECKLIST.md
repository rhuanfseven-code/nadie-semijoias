# ✅ CHECKLIST DE IMPLANTAÇÃO — Nadiè Semijoias v2.0

## FASE 1 — Firebase (faça ANTES do deploy)

### 1.1 Criar Projeto Firebase
- [ ] Acesse https://console.firebase.google.com
- [ ] Clique em "Criar projeto"
- [ ] Nome: `nadie-semijoias`
- [ ] Desabilite Google Analytics (opcional)
- [ ] Aguarde a criação

### 1.2 Configurar Authentication
- [ ] No Firebase Console: Build → Authentication → Começar
- [ ] Ative o provedor: **E-mail/senha**
- [ ] Crie o usuário admin:
  - Vá em Users → Adicionar usuário
  - E-mail: `admin@nadie.com.br` (ou o e-mail que preferir)
  - Senha: use uma senha forte com letras, números e caracteres especiais
- [ ] **NUNCA** salve essa senha no código — use gerenciador de senhas

### 1.3 Criar Banco Firestore
- [ ] Build → Firestore Database → Criar banco de dados
- [ ] Inicie em **modo produção**
- [ ] Escolha a região: `us-east1` (ou `southamerica-east1` para São Paulo)
- [ ] Após criar, vá em Regras e cole o conteúdo de `firebase/firestore.rules`
- [ ] Clique em Publicar

### 1.4 Criar Firebase Storage
- [ ] Build → Storage → Começar
- [ ] Inicie em modo produção
- [ ] Escolha a mesma região do Firestore
- [ ] Após criar, vá em Regras e cole o conteúdo de `firebase/storage.rules`
- [ ] Clique em Publicar

### 1.5 Registrar App Web
- [ ] Visão geral do projeto → Adicionar app → Web (</> )
- [ ] Nome do app: `nadie-site`
- [ ] Copie o objeto `firebaseConfig` gerado
- [ ] Abra o arquivo `assets/js/firebase-config.js`
- [ ] Substitua os valores placeholder pelas suas credenciais reais:
  ```js
  apiKey:            "AIzaSy...",
  authDomain:        "nadie-semijoias.firebaseapp.com",
  projectId:         "nadie-semijoias",
  storageBucket:     "nadie-semijoias.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123:web:abc123"
  ```

### 1.6 Criar dados iniciais (Settings)
- [ ] Acesse o Firestore Console
- [ ] Crie coleção: `settings`
- [ ] Documento ID: `siteConfig`
- [ ] Campos iniciais:
  - `waNumber` (string): `5565984640818`
  - `location` (string): `Cuiabá & Várzea Grande · MT`
  - `categories` (array): `["Joias","Semijoias","Prata","Bijuterias"]`
  - `heroTitle` (string): `Joias que contam sua história`
  - `heroSubtitle` (string): `Semijoias, prata 925 e bijuterias selecionadas com cuidado.`
  - `footerText` (string): `© 2025 Nadiè Semijoias. Todos os direitos reservados.`

---

## FASE 2 — Configuração do Projeto

### 2.1 Atualizar firebase-config.js
- [ ] Confirme que `assets/js/firebase-config.js` tem as credenciais corretas
- [ ] Confirme que `authDomain`, `projectId` e `storageBucket` estão corretos

### 2.2 Confirmar Netlify.toml
- [ ] Abra `netlify.toml`
- [ ] Na linha `Content-Security-Policy`, confirme que `nadie-semijoias.firebaseapp.com` é o seu authDomain real
- [ ] Se usar outro domínio do projeto Firebase, atualize todas as ocorrências

### 2.3 Testar localmente (opcional mas recomendado)
- [ ] Instale um servidor local: `npm install -g serve` ou use Live Server (VS Code)
- [ ] Execute: `serve .` na raiz do projeto
- [ ] Acesse `http://localhost:3000`
- [ ] Confirme que o site carrega sem erros no console
- [ ] Acesse `http://localhost:3000/admin/`
- [ ] Faça login com as credenciais criadas no Firebase
- [ ] Crie um produto de teste

---

## FASE 3 — Deploy no Netlify

### 3.1 Conectar repositório
- [ ] Faça push do projeto para GitHub/GitLab
- [ ] Acesse https://app.netlify.com → Add new site → Import from Git
- [ ] Selecione o repositório
- [ ] Build command: (deixe vazio)
- [ ] Publish directory: `.`
- [ ] Clique em Deploy

### 3.2 Configurar domínio personalizado (opcional)
- [ ] Netlify Console → Domain management → Add custom domain
- [ ] Siga as instruções de DNS fornecidas
- [ ] Aguarde a propagação (pode levar até 48h)
- [ ] Confirme que HTTPS está ativo (ícone de cadeado)

### 3.3 Atualizar Firebase Authorized Domains
- [ ] Firebase Console → Authentication → Settings → Authorized domains
- [ ] Adicione o domínio do Netlify: `seu-site.netlify.app`
- [ ] Se tiver domínio personalizado, adicione também: `seudominio.com.br`

### 3.4 Atualizar Content-Security-Policy
- [ ] Abra `netlify.toml`
- [ ] Adicione o domínio do seu site na diretiva `frame-src` se necessário

---

## FASE 4 — Pós-Deploy

### 4.1 Testes de fumaça
- [ ] Site abre normalmente em `https://seu-site.netlify.app`
- [ ] Painel admin abre em `https://seu-site.netlify.app/admin/`
- [ ] Login funciona com o e-mail/senha criados
- [ ] Login com credenciais erradas exibe mensagem de erro
- [ ] Dashboard carrega (pode estar vazio no início)
- [ ] Criar produto com imagem → confirmar upload no Firebase Storage
- [ ] Produto aparece no site público após criação
- [ ] Botão "Quero Comprar" abre o modal de compra
- [ ] Formulário de compra → "Enviar Pedido" abre o WhatsApp
- [ ] Exportar backup funciona (baixa arquivo JSON)

### 4.2 Segurança pós-deploy
- [ ] Abra o site → F12 → Console: confirme que não há erros de segurança
- [ ] Tente acessar `/admin/` sem estar logado: deve exibir a tela de login
- [ ] Tente manipular o localStorage: não deve dar acesso ao painel
- [ ] Firestore Rules: teste que um usuário não autenticado não consegue escrever

### 4.3 Configurações iniciais via painel
- [ ] Login no admin → Layout:
  - [ ] Fazer upload da logo
  - [ ] Configurar número de WhatsApp
  - [ ] Configurar localização
  - [ ] Configurar redes sociais
  - [ ] Ajustar categorias se necessário
- [ ] Salvar configurações

---

## ✅ CHECKLIST DE MANUTENÇÃO FUTURA

### Semanal
- [ ] Verificar produtos com estoque baixo (Dashboard → Alertas de Estoque)
- [ ] Checar pedidos recebidos via WhatsApp
- [ ] Atualizar preços e promoções se necessário

### Mensal
- [ ] Exportar backup completo (Dashboard → Exportar Backup)
- [ ] Guardar o arquivo JSON em local seguro (Google Drive, HD externo)
- [ ] Revisar analytics: produtos mais vistos vs. mais pedidos
- [ ] Verificar validade dos cupons de desconto
- [ ] Revisar histórico de alterações (aba Histórico)

### Trimestral
- [ ] Atualizar imagens dos produtos
- [ ] Revisar e atualizar descrições
- [ ] Checar se links sociais estão corretos
- [ ] Testar formulário de compra end-to-end

### A cada 6 meses
- [ ] Verificar se há atualizações do Firebase SDK
- [ ] Atualizar a versão do SDK em `firebase-config.js` se necessário:
  `https://www.gstatic.com/firebasejs/10.12.0/` → nova versão
- [ ] Revisar regras do Firestore e Storage
- [ ] Testar backup e restauração

### Em caso de emergência
- [ ] Se site sair do ar: verificar status do Firebase em https://status.firebase.google.com
- [ ] Se perder acesso ao admin: usar Firebase Console → Authentication para resetar senha
- [ ] Se dados corrompidos: restaurar backup via painel (⬆️ no header do admin)
- [ ] Contato de suporte técnico: guardar este documento em local seguro

---

## 📂 MAPA DE ARQUIVOS

```
nadie-semijoias/
├── index.html                   ← Site público (NÃO editar direto)
├── admin/
│   └── index.html               ← Painel admin (NÃO editar direto)
├── assets/
│   ├── css/
│   │   ├── tokens.css           ← Cores e variáveis → EDITAR AQUI para mudar cores
│   │   ├── base.css             ← Reset e animações
│   │   ├── components.css       ← Botões, modais, toasts
│   │   ├── site.css             ← Estilos do site
│   │   └── admin.css            ← Estilos do painel
│   └── js/
│       ├── firebase-config.js   ← CREDENCIAIS FIREBASE → EDITAR AQUI
│       ├── auth.js              ← Autenticação
│       ├── db.js                ← Banco de dados
│       ├── storage.js           ← Upload de imagens
│       ├── site.js              ← Lógica do site
│       └── admin.js             ← Lógica do painel
├── firebase/
│   ├── firestore.rules          ← Regras de segurança → colar no Firebase Console
│   └── storage.rules            ← Regras de storage → colar no Firebase Console
├── netlify.toml                 ← Config Netlify
└── CHECKLIST.md                 ← Este arquivo
```

---

## ⚠️ NUNCA FAÇA ISSO

- ❌ Nunca salve senhas em arquivos de código
- ❌ Nunca compartilhe o arquivo `firebase-config.js` publicamente com dados reais
- ❌ Nunca desative as Security Rules do Firebase
- ❌ Nunca use modo "desenvolvimento" do Firestore em produção
- ❌ Nunca delete a coleção `settings` no Firestore sem backup
- ❌ Nunca altere as regras do Firestore para `allow read, write: if true`

---

## 🔐 RECUPERAÇÃO DE ACESSO

Se perder a senha do admin:
1. Acesse https://console.firebase.google.com
2. Vá em Authentication → Users
3. Encontre o e-mail do admin
4. Clique nos 3 pontinhos → Redefinir senha
5. Um link será enviado para o e-mail cadastrado
