// middleware/authMiddleware.js — Autenticação JWT e controle de acesso RBAC
const { verifyToken } = require('../auth/jwt');
const { logAccess }   = require('./logger');

// ─── VALIDAR JWT ──────────────────────────────────────────────────────────────
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logAccess(null, null, 'API_ACCESS', req.path, false, 'Token ausente no header');
    return res.status(401).json({ error: 'Token de acesso necessário', code: 'TOKEN_MISSING' });
  }

  const token = authHeader.slice(7); // remove "Bearer "

  try {
    const payload = verifyToken(token);

    // Garante que é um token de acesso completo (não mfa_pending)
    if (payload.type !== 'access') {
      return res.status(401).json({ error: 'Token inválido para este recurso', code: 'INVALID_TOKEN_TYPE' });
    }

    req.user = payload; // Disponibiliza o payload para os controllers
    next();
  } catch (err) {
    const expired  = err.name === 'TokenExpiredError';
    const message  = expired ? 'Sessão expirada. Faça login novamente.' : 'Token inválido.';
    const code     = expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';

    logAccess(null, null, 'API_ACCESS', req.path, false, message);
    return res.status(401).json({ error: message, code, expired });
  }
}

// ─── AUTORIZAR POR PAPEL (RBAC) ───────────────────────────────────────────────
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Não autenticado', code: 'NOT_AUTHENTICATED' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      logAccess(
        req.user.sub,
        req.user.username,
        'UNAUTHORIZED_ACCESS',
        req.path,
        false,
        `Papel '${req.user.role}' não autorizado. Requer: ${allowedRoles.join(' ou ')}`
      );
      return res.status(403).json({
        error:    'Acesso negado. Permissão insuficiente para este recurso.',
        code:     'FORBIDDEN',
        required: allowedRoles,
        current:  req.user.role,
      });
    }

    next();
  };
}

module.exports = { authenticate, authorize };
