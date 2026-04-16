// controllers/authController.js — Login e verificação MFA
const bcrypt = require('bcryptjs');
const { getDB }                            = require('../database/db');
const { generateMFAToken, generateAccessToken, verifyToken } = require('../auth/jwt');
const { generateMFACode, verifyMFACode }   = require('../auth/mfa');
const { logAccess }                        = require('../middleware/logger');

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const db   = getDB();
    const user = db.prepare('SELECT * FROM users WHERE username = ? AND active = 1').get(username.trim());

    // Compara senha (protegido contra timing attack via bcrypt)
    const validPass = user && bcrypt.compareSync(password, user.password_hash);

    if (!user || !validPass) {
      logAccess(null, username, 'LOGIN_FAIL', '/auth/login', false, 'Credenciais inválidas');
      return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    }

    // Gera código MFA e token temporário
    const mfaCode  = generateMFACode(user.id);
    const mfaToken = generateMFAToken(user.id);

    // Atualiza último login
    db.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);

    logAccess(user.id, user.username, 'LOGIN_MFA_SENT', '/auth/login', true, 'Aguardando verificação MFA');

    // ⚠️  Em produção: envie por SMS/e-mail. Para demo, exibe no console.
    console.log('\n┌────────────────────────────────────┐');
    console.log(`│  🔑  CÓDIGO MFA — ${username.padEnd(16)} │`);
    console.log(`│      ${mfaCode.padStart(10).padEnd(30)}  │`);
    console.log('└────────────────────────────────────┘\n');

    res.json({
      message:      'Credenciais válidas. Verifique o código MFA.',
      mfa_required: true,
      mfa_token:    mfaToken,
      // Em DEV: entregamos o código na resposta para facilitar testes
      ...(process.env.NODE_ENV !== 'production' && { demo_mfa_code: mfaCode }),
    });
  } catch (err) {
    console.error('login error:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  }
};

// ─── POST /api/auth/mfa/verify ────────────────────────────────────────────────
exports.verifyMFA = (req, res) => {
  try {
    const { mfa_token, mfa_code } = req.body;

    if (!mfa_token || !mfa_code) {
      return res.status(400).json({ error: 'Token MFA e código são obrigatórios.' });
    }

    // Valida token temporário
    let payload;
    try {
      payload = verifyToken(mfa_token);
    } catch (e) {
      return res.status(401).json({ error: 'Token MFA inválido ou expirado. Faça login novamente.' });
    }

    if (payload.type !== 'mfa_pending') {
      return res.status(401).json({ error: 'Token inválido para esta operação.' });
    }

    // Valida código MFA
    const result = verifyMFACode(payload.sub, mfa_code);
    if (!result.valid) {
      logAccess(payload.sub, null, 'MFA_FAIL', '/auth/mfa/verify', false, result.error);
      return res.status(401).json({ error: result.error });
    }

    // Busca usuário e gera token de acesso completo
    const db   = getDB();
    const user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(payload.sub);

    if (!user) {
      return res.status(401).json({ error: 'Usuário não encontrado ou inativo.' });
    }

    const accessToken = generateAccessToken(user);

    logAccess(user.id, user.username, 'LOGIN_SUCCESS', '/auth/mfa/verify', true, `Role: ${user.role}`);

    res.json({
      message:      'Autenticação concluída com sucesso!',
      access_token: accessToken,
      token_type:   'Bearer',
      expires_in:   300, // 5 min em segundos
      user: {
        id:        user.id,
        username:  user.username,
        full_name: user.full_name,
        role:      user.role,
        email:     user.email,
      },
    });
  } catch (err) {
    console.error('verifyMFA error:', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  }
};

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
exports.getMe = (req, res) => {
  const { sub, username, full_name, role, permissions } = req.user;
  res.json({
    user: { id: sub, username, full_name, role, permissions },
  });
};

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
exports.logout = (req, res) => {
  logAccess(req.user.sub, req.user.username, 'LOGOUT', '/auth/logout', true, 'Sessão encerrada');
  // JWT é stateless: o cliente apenas descarta o token.
  res.json({ message: 'Logout realizado. Descarte o token no cliente.' });
};
