// auth/mfa.js — Geração e verificação de códigos MFA
// Em produção: usar Redis + envio por SMS/e-mail (ex: Twilio, SES)

const MFA_TTL_MS    = 5 * 60 * 1000; // 5 minutos
const MAX_ATTEMPTS  = 3;

// Armazenamento em memória: userId → { code, expiresAt, attempts }
const mfaStore = new Map();

// ─── GERAR CÓDIGO ─────────────────────────────────────────────────────────────
function generateMFACode(userId) {
  const code = String(Math.floor(100000 + Math.random() * 900000)); // 6 dígitos
  mfaStore.set(String(userId), {
    code,
    expiresAt: Date.now() + MFA_TTL_MS,
    attempts:  0,
  });
  return code;
}

// ─── VERIFICAR CÓDIGO ─────────────────────────────────────────────────────────
function verifyMFACode(userId, inputCode) {
  const key    = String(userId);
  const stored = mfaStore.get(key);

  if (!stored) {
    return { valid: false, error: 'Código MFA não encontrado ou expirado. Faça login novamente.' };
  }

  if (Date.now() > stored.expiresAt) {
    mfaStore.delete(key);
    return { valid: false, error: 'Código MFA expirado. Faça login novamente.' };
  }

  if (stored.attempts >= MAX_ATTEMPTS) {
    mfaStore.delete(key);
    return { valid: false, error: 'Número máximo de tentativas atingido. Faça login novamente.' };
  }

  if (stored.code !== String(inputCode).trim()) {
    stored.attempts++;
    const remaining = MAX_ATTEMPTS - stored.attempts;
    return {
      valid: false,
      error: remaining > 0
        ? `Código inválido. ${remaining} tentativa(s) restante(s).`
        : 'Código inválido. Nenhuma tentativa restante.',
    };
  }

  mfaStore.delete(key);
  return { valid: true };
}

// ─── LIMPAR CÓDIGOS EXPIRADOS (chamado periodicamente) ───────────────────────
function cleanExpiredCodes() {
  const now = Date.now();
  for (const [key, val] of mfaStore.entries()) {
    if (now > val.expiresAt) mfaStore.delete(key);
  }
}

// Limpa a cada 10 minutos
setInterval(cleanExpiredCodes, 10 * 60 * 1000);

module.exports = { generateMFACode, verifyMFACode };
