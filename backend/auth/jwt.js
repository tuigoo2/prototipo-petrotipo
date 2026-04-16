// auth/jwt.js — Geração e validação de tokens JWT
const jwt = require('jsonwebtoken');

// ─── MAPA DE PERMISSÕES POR PAPEL ────────────────────────────────────────────
const ROLE_PERMISSIONS = {
  tecnico: {
    nivel: 1,
    equipamentos: ['basico'],
    alertas:      ['basico'],
    descricao:    'Acesso a dados básicos de campo',
  },
  supervisor: {
    nivel: 2,
    equipamentos: ['basico', 'intermediario'],
    alertas:      ['basico', 'intermediario'],
    descricao:    'Acesso a dados operacionais e técnicos',
  },
  admin: {
    nivel: 3,
    equipamentos: ['basico', 'intermediario', 'restrito'],
    alertas:      ['basico', 'intermediario', 'restrito'],
    descricao:    'Acesso total ao sistema',
  },
};

// ─── TOKEN DE PRÉ-AUTENTICAÇÃO (aguardando MFA) ───────────────────────────────
function generateMFAToken(userId) {
  return jwt.sign(
    { sub: userId, type: 'mfa_pending' },
    process.env.JWT_SECRET,
    { expiresIn: '5m', issuer: 'petrobras-ai' }
  );
}

// ─── TOKEN DE ACESSO COMPLETO (após MFA) ─────────────────────────────────────
function generateAccessToken(user) {
  const permissions = ROLE_PERMISSIONS[user.role];
  return jwt.sign(
    {
      sub:         user.id,
      username:    user.username,
      full_name:   user.full_name,
      role:        user.role,
      permissions,
      type:        'access',
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRY || '5m',
      issuer:    'petrobras-ai',
    }
  );
}

// ─── VERIFICAÇÃO ──────────────────────────────────────────────────────────────
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { issuer: 'petrobras-ai' });
}

// ─── DECODIFICA SEM VERIFICAR (para leitura do payload em erros) ──────────────
function decodeToken(token) {
  return jwt.decode(token);
}

module.exports = { generateMFAToken, generateAccessToken, verifyToken, decodeToken, ROLE_PERMISSIONS };
