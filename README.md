# 🛢️ PETROBRAS AI — Sistema Seguro de Acesso a Dados Corporativos

> Protótipo full-stack de acesso seguro a dados industriais via IA, com MFA, JWT, RBAC e interface "óculos inteligentes".

---

## 📐 Arquitetura

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         FLUXO SEGURO DE DADOS                           │
│                                                                         │
│  [Usuário]                                                              │
│     │                                                                   │
│     ▼                                                                   │
│  [Frontend - HUD/Óculos]  ←── NUNCA acessa banco diretamente           │
│     │  JWT Bearer Token                                                 │
│     ▼                                                                   │
│  [Backend Express]  ←── Valida JWT · Verifica RBAC · Audita logs       │
│     │                                                                   │
│     ├──→ [API de Dados]  ←── Exige JWT válido · Filtra por nível       │
│     │        │                                                          │
│     │        ▼                                                          │
│     │    [SQLite DB]  ←── NUNCA acessado pelo frontend ou pela IA      │
│     │                                                                   │
│     └──→ [Gemini AI]  ←── Recebe APENAS dados já autorizados           │
│              │              API key protegida no servidor               │
│              ▼                                                          │
│         [Resposta em linguagem natural]                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 🗂️ Estrutura de Pastas

```
petrobras-ai/
├── backend/
│   ├── server.js                 ← Entrada principal (Express)
│   ├── .env.example              ← Variáveis de ambiente (copie como .env)
│   ├── package.json
│   ├── auth/
│   │   ├── jwt.js                ← Geração/validação de tokens JWT
│   │   └── mfa.js                ← Geração/verificação de códigos MFA
│   ├── controllers/
│   │   ├── authController.js     ← Login, MFA, logout
│   │   ├── dataController.js     ← API de dados protegida (RBAC)
│   │   └── assistantController.js← Orquestra dados + IA
│   ├── database/
│   │   ├── db.js                 ← Singleton de conexão SQLite
│   │   └── init.js               ← Criação de tabelas + seed de dados
│   ├── middleware/
│   │   ├── authMiddleware.js     ← authenticate + authorize (RBAC)
│   │   └── logger.js             ← Auditoria de acessos
│   ├── routes/
│   │   ├── auth.js               ← /api/auth/*
│   │   ├── assistant.js          ← /api/assistant/*
│   │   └── data.js               ← /api/dados/*
│   └── services/
│       ├── dataService.js        ← Queries ao banco (sem expor ao frontend)
│       └── geminiService.js      ← Integração Gemini (API key protegida)
└── frontend/
    ├── login.html                ← Tela de login
    ├── mfa.html                  ← Verificação MFA
    ├── index.html                ← Painel principal (HUD)
    ├── app.js                    ← Lógica do frontend
    └── style.css                 ← Estilo HUD industrial
```

---

## ⚙️ Instalação e Execução

### Pré-requisitos
- **Node.js v18+** — https://nodejs.org
- Terminal (macOS/Linux/Windows com Git Bash ou WSL)

### Passo a passo

**1. Instale as dependências e inicialize o banco:**
```bash
cd backend
npm install
cp .env.example .env
node database/init.js
```

**2. (Opcional) Configure o Gemini AI:**
Edite o arquivo `backend/.env` e adicione sua chave:
```
GEMINI_API_KEY=sua-chave-aqui
```
Obtenha gratuitamente em: https://aistudio.google.com/app/apikey

> Sem a chave, o sistema funciona em **modo demonstração** com respostas mock.

**3. Inicie o servidor:**
```bash
node server.js
```

**4. Acesse no navegador:**
```
http://localhost:3001
```

---

## 👤 Usuários de Teste

| Usuário       | Senha           | Papel      | Nível de Acesso         |
|---------------|-----------------|------------|-------------------------|
| `tecnico1`    | `Tecnico@123`   | técnico    | Dados básicos           |
| `supervisor1` | `Supervisor@123`| supervisor | Dados básicos + técnicos|
| `admin`       | `Admin@123`     | admin      | Acesso total            |

---

## 🔐 Fluxo de Autenticação

```
1. POST /api/auth/login
   → Valida usuário/senha (bcrypt)
   → Gera código MFA (6 dígitos)
   → Retorna mfa_token (JWT de 5 min, tipo: mfa_pending)
   → [DEV] Exibe código no console E na resposta (demo_mfa_code)

2. POST /api/auth/mfa/verify
   → Valida mfa_token
   → Verifica código MFA (máx. 3 tentativas, expira em 5 min)
   → Retorna access_token (JWT de 5 min, tipo: access, com role + permissions)

3. Todas as requisições seguintes:
   → Header: Authorization: Bearer <access_token>
   → Backend valida JWT + verifica tipo + verifica permissões RBAC
```

---

## 🧩 Endpoints da API

### Autenticação
| Método | Endpoint              | Autenticação | Descrição          |
|--------|-----------------------|--------------|--------------------|
| POST   | `/api/auth/login`     | Não          | Login com senha    |
| POST   | `/api/auth/mfa/verify`| mfa_token    | Verificação MFA    |
| GET    | `/api/auth/me`        | access_token | Dados do usuário   |
| POST   | `/api/auth/logout`    | access_token | Encerrar sessão    |

### Dados (todos exigem access_token válido)
| Método | Endpoint                     | Técnico | Supervisor | Admin |
|--------|------------------------------|---------|------------|-------|
| GET    | `/api/dados/equipamentos`    | básico  | básico+int | tudo  |
| GET    | `/api/dados/equipamentos/:id`| básico  | básico+int | tudo  |
| GET    | `/api/dados/alertas`         | básico  | básico+int | tudo  |

### Assistente IA
| Método | Endpoint               | Descrição                              |
|--------|------------------------|----------------------------------------|
| POST   | `/api/assistant/query` | Pergunta para IA (dados filtrados RBAC)|

---

## 🧪 Cenários de Teste

### Cenário 1 — Técnico consulta equipamento (✅ permitido)
1. Faça login com `tecnico1 / Tecnico@123`
2. Verifique o MFA (código aparece no console e na tela demo)
3. Pergunte: *"Quais equipamentos precisam de manutenção?"*
4. ✅ Recebe resposta com dados básicos

### Cenário 2 — Técnico tenta acessar dado restrito (❌ negado)
```bash
# Após login como técnico1, obtenha o token e teste:
curl -H "Authorization: Bearer <seu_token>" \
  http://localhost:3001/api/dados/equipamentos/6
```
4. ❌ Retorna 403 Forbidden: "nível de sensibilidade insuficiente"

### Cenário 3 — Token expirado (❌ acesso negado)
1. Aguarde 5 minutos com a sessão aberta
2. Tente enviar uma pergunta
3. ❌ O timer na tela chega a 00:00 → redireciona para login

### Cenário 4 — Admin acessa dados restritos (✅ permitido)
1. Faça login com `admin / Admin@123`
2. Pergunte: *"Status do Reator R-501 e custos operacionais"*
3. ✅ Recebe todos os dados incluindo dados confidenciais

### Cenário 5 — Verificação sem token (❌ bloqueado)
```bash
curl http://localhost:3001/api/dados/equipamentos
# Retorna: 401 "Token de acesso necessário"
```

---

## 🔒 Segurança Implementada

| Mecanismo             | Implementação                                   |
|-----------------------|-------------------------------------------------|
| Hash de senhas        | bcryptjs com salt 12 rounds                     |
| MFA                   | Código 6 dígitos, 5 min TTL, máx. 3 tentativas |
| JWT com expiração     | 5 minutos, assinatura HS256                     |
| RBAC por papel        | técnico / supervisor / admin com níveis         |
| Rate limiting         | 15 tentativas de login / 15 min                 |
| Helmet                | Headers HTTP de segurança                       |
| Auditoria             | Logs de todo acesso no banco + console          |
| API key protegida     | Gemini key NUNCA exposta no frontend            |
| Filtro de dados       | IA recebe APENAS dados autorizados para o papel |
| CORS restrito         | Apenas origem configurada em FRONTEND_URL       |

---

## 🤖 Como a IA é Chamada (de forma segura)

```
Frontend → POST /api/assistant/query (com JWT)
              ↓
         Backend valida JWT
              ↓
         Verifica permissões RBAC do usuário
              ↓
         Busca dados no banco (filtrado por nível)
              ↓
         Remove campos sensíveis conforme papel
              ↓
         Envia pergunta + dados filtrados para Gemini
         (API key NUNCA sai do servidor)
              ↓
         Retorna resposta em linguagem natural
              ↓
Frontend recebe apenas o texto da resposta
```

---

## 📋 Logs de Auditoria

O sistema registra **cada acesso** com:
- ID e username do usuário
- Ação realizada
- Recurso acessado
- Se foi permitido ou negado
- Timestamp

Exemplo no console:
```
[2024-01-15T10:30:45Z] ✅ | Usuário: tecnico1     | Ação: READ_EQUIPAMENTOS      | Recurso: /dados/equipamentos        | Role: tecnico | Níveis: basico | Registros: 3
[2024-01-15T10:31:02Z] ❌ | Usuário: tecnico1     | Ação: READ_EQUIP_DETAIL       | Recurso: /dados/equipamentos/6      | Nível 'restrito' não autorizado para role 'tecnico'
```
