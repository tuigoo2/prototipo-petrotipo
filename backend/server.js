// server.js — Ponto de entrada da aplicação
require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const path       = require('path');

const authRoutes      = require('./routes/auth');
const assistantRoutes = require('./routes/assistant');
const dataRoutes      = require('./routes/data');
const { requestLogger } = require('./middleware/logger');

const app  = express();
const PORT = process.env.PORT || 3001;

// ─── SEGURANÇA ────────────────────────────────────────────────────────────────

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'"],   // necessário para scripts inline do frontend demo
      styleSrc:   ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc:    ["'self'", 'https://fonts.gstatic.com'],
      connectSrc: ["'self'"],
    },
  },
}));

app.use(cors({
  origin:  process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ─── RATE LIMITING ────────────────────────────────────────────────────────────

// Global
app.use('/api/', rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      200,
  message:  { error: 'Muitas requisições. Tente novamente em 15 minutos.' },
}));

// Mais restrito para login (anti brute-force)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      15,
  message:  { error: 'Muitas tentativas de login. Tente novamente em 15 minutos.' },
});

// ─── PARSERS ──────────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// ─── LOGGING DE REQUISIÇÕES ───────────────────────────────────────────────────
app.use('/api/', requestLogger);

// ─── FRONTEND (arquivos estáticos) ────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../frontend'), {
  index: false, // não serve index.html automaticamente — o controle fica nas rotas abaixo
}));

// ─── ROTAS DA API ─────────────────────────────────────────────────────────────
app.use('/api/auth',      loginLimiter, authRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/dados',     dataRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status:     'ok',
    timestamp:  new Date().toISOString(),
    gemini_configured: !!(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'sua-chave-aqui'),
  });
});

// ─── ROTAS DO FRONTEND ────────────────────────────────────────────────────────
app.get('/',      (_, res) => res.sendFile(path.join(__dirname, '../frontend/login.html')));
app.get('/mfa',   (_, res) => res.sendFile(path.join(__dirname, '../frontend/mfa.html')));
app.get('/app',   (_, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));

// 404 para rotas de API desconhecidas
app.use('/api/*', (_, res) => res.status(404).json({ error: 'Endpoint não encontrado.' }));

// Fallback: qualquer outra rota vai para o login
app.get('*', (_, res) => res.sendFile(path.join(__dirname, '../frontend/login.html')));

// ─── HANDLER GLOBAL DE ERROS ──────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('❌ Erro não tratado:', err.message);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Erro interno do servidor.'
      : err.message,
  });
});

// ─── INICIALIZAR ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║   🛢️  PETROBRAS AI — Sistema de Campo        ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log(`\n🚀  Servidor: http://localhost:${PORT}`);
  console.log(`📡  API:      http://localhost:${PORT}/api`);
  console.log(`🔒  Ambiente: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🤖  Gemini:   ${process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'sua-chave-aqui' ? '✅ configurado' : '⚠️  não configurado (modo demo)'}`);
  console.log('\n📋  Usuários de teste:');
  console.log('    tecnico1    / Tecnico@123     (técnico)');
  console.log('    supervisor1 / Supervisor@123  (supervisor)');
  console.log('    admin       / Admin@123       (admin)');
  console.log('\n🔑  O código MFA aparece neste console após o login.\n');
});

module.exports = app;
