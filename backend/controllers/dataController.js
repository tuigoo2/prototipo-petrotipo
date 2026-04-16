// controllers/dataController.js — API de dados protegida por JWT + RBAC
const dataService = require('../services/dataService');
const { logAccess } = require('../middleware/logger');

// ─── GET /api/dados/equipamentos ──────────────────────────────────────────────
exports.getEquipamentos = (req, res) => {
  try {
    const { sub, username, role, permissions } = req.user;
    const niveis = permissions.equipamentos;

    const data = dataService.getEquipamentosByNiveis(niveis);

    // Técnicos não veem dados financeiros/técnicos detalhados
    const safeData = data.map(e => {
      if (role === 'tecnico') {
        const { dados_tecnicos, custo_operacional, ...safe } = e;
        return safe;
      }
      return e;
    });

    logAccess(sub, username, 'READ_EQUIPAMENTOS', '/dados/equipamentos', true,
      `Role: ${role} | Níveis: ${niveis.join(',')} | Registros: ${safeData.length}`);

    res.json({
      data,
      count:          safeData.length,
      niveis_acesso:  niveis,
      timestamp:      new Date().toISOString(),
    });
  } catch (err) {
    console.error('getEquipamentos error:', err);
    res.status(500).json({ error: 'Erro ao buscar equipamentos.' });
  }
};

// ─── GET /api/dados/equipamentos/:id ─────────────────────────────────────────
exports.getEquipamentoById = (req, res) => {
  try {
    const { sub, username, role, permissions } = req.user;
    const id    = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const equip = dataService.getEquipamentoById(id);

    if (!equip) {
      return res.status(404).json({ error: 'Equipamento não encontrado.' });
    }

    if (!permissions.equipamentos.includes(equip.nivel_sensibilidade)) {
      logAccess(sub, username, 'READ_EQUIP_DETAIL', `/dados/equipamentos/${id}`, false,
        `Nível '${equip.nivel_sensibilidade}' não autorizado para role '${role}'`);
      return res.status(403).json({
        error:              'Acesso negado: nível de sensibilidade insuficiente.',
        nivel_requerido:    equip.nivel_sensibilidade,
        niveis_disponiveis: permissions.equipamentos,
      });
    }

    logAccess(sub, username, 'READ_EQUIP_DETAIL', `/dados/equipamentos/${id}`, true,
      `Equip: ${equip.nome} | Role: ${role}`);

    // Oculta campos sensíveis para técnico mesmo com acesso ao registro
    let safeEquip = equip;
    if (role === 'tecnico') {
      const { dados_tecnicos, custo_operacional, ...safe } = equip;
      safeEquip = safe;
    }

    res.json({ data: safeEquip });
  } catch (err) {
    console.error('getEquipamentoById error:', err);
    res.status(500).json({ error: 'Erro ao buscar equipamento.' });
  }
};

// ─── GET /api/dados/alertas ───────────────────────────────────────────────────
exports.getAlertas = (req, res) => {
  try {
    const { sub, username, role, permissions } = req.user;
    const niveis = permissions.alertas;

    const data = dataService.getAlertasByNiveis(niveis);

    logAccess(sub, username, 'READ_ALERTAS', '/dados/alertas', true,
      `Role: ${role} | Níveis: ${niveis.join(',')} | Registros: ${data.length}`);

    res.json({
      data,
      count:         data.length,
      niveis_acesso: niveis,
      timestamp:     new Date().toISOString(),
    });
  } catch (err) {
    console.error('getAlertas error:', err);
    res.status(500).json({ error: 'Erro ao buscar alertas.' });
  }
};
