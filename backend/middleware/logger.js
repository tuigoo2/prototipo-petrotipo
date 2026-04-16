// middleware/logger.js — Registro de auditoria (console + banco)
const { getDB } = require('../database/db');

const ICONS = { true: '✅', false: '❌' };
const PAD   = 20;

function logAccess(userId, username, action, resource, allowed, details = '') {
  const ts   = new Date().toISOString();
  const icon = ICONS[allowed];
  const user = username ? username.padEnd(12) : 'N/A'.padEnd(12);

  // Console
  console.log(
    `[${ts}] ${icon} | ` +
    `Usuário: ${user} | ` +
    `Ação: ${action.padEnd(PAD)} | ` +
    `Recurso: ${(resource || '-').padEnd(PAD)} | ` +
    `${details}`
  );

  // Banco (não quebra a aplicação se falhar)
  try {
    const db = getDB();
    db.prepare(`
      INSERT INTO access_logs (user_id, username, action, resource, allowed, details)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId ?? null, username ?? null, action, resource ?? null, allowed ? 1 : 0, details);
  } catch (_) { /* silencioso */ }
}

// Middleware Express para logar todas as requisições de API
function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const ms      = Date.now() - start;
    const allowed = res.statusCode < 400;
    const user    = req.user;
    logAccess(
      user?.sub,
      user?.username,
      `${req.method} ${req.path}`,
      req.originalUrl,
      allowed,
      `${res.statusCode} (${ms}ms)`
    );
  });
  next();
}

module.exports = { logAccess, requestLogger };
