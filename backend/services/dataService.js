// services/dataService.js — Acesso ao banco com filtragem por nível
const { getDB } = require('../database/db');

// ─── EQUIPAMENTOS ─────────────────────────────────────────────────────────────

/**
 * Retorna equipamentos acessíveis pelos níveis permitidos do usuário.
 * @param {string[]} niveis - ex: ['basico', 'intermediario']
 */
function getEquipamentosByNiveis(niveis) {
  const db     = getDB();
  const marks  = niveis.map(() => '?').join(',');
  return db.prepare(`
    SELECT * FROM equipamentos
    WHERE nivel_sensibilidade IN (${marks})
    ORDER BY
      CASE status
        WHEN 'critico'     THEN 1
        WHEN 'manutencao'  THEN 2
        WHEN 'operacional' THEN 3
        ELSE 4
      END,
      nome ASC
  `).all(...niveis);
}

/**
 * Retorna um equipamento pelo ID (sem filtro de nível — filtrar no controller).
 */
function getEquipamentoById(id) {
  return getDB().prepare('SELECT * FROM equipamentos WHERE id = ?').get(id);
}

// ─── ALERTAS ──────────────────────────────────────────────────────────────────

/**
 * Retorna alertas com nome do equipamento relacionado, filtrado por nível.
 */
function getAlertasByNiveis(niveis) {
  const db    = getDB();
  const marks = niveis.map(() => '?').join(',');
  return db.prepare(`
    SELECT
      a.*,
      e.nome        AS equipamento_nome,
      e.localizacao AS equipamento_local,
      e.tipo        AS equipamento_tipo
    FROM alertas a
    LEFT JOIN equipamentos e ON a.equipamento_id = e.id
    WHERE a.nivel_sensibilidade IN (${marks})
    ORDER BY
      CASE a.severidade
        WHEN 'emergencia' THEN 1
        WHEN 'critico'    THEN 2
        WHEN 'aviso'      THEN 3
        ELSE 4
      END,
      a.criado_em DESC
  `).all(...niveis);
}

// ─── USUÁRIOS ────────────────────────────────────────────────────────────────

/** Retorna usuário sem expor o hash da senha. */
function getUserById(id) {
  return getDB()
    .prepare('SELECT id, username, full_name, role, email, active, last_login FROM users WHERE id = ?')
    .get(id);
}

// ─── LOGS DE AUDITORIA ────────────────────────────────────────────────────────

/** Retorna últimas N entradas do log de acesso. */
function getRecentLogs(limit = 50) {
  return getDB()
    .prepare('SELECT * FROM access_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit);
}

module.exports = {
  getEquipamentosByNiveis,
  getEquipamentoById,
  getAlertasByNiveis,
  getUserById,
  getRecentLogs,
};
