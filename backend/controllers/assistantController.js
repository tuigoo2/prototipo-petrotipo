// controllers/assistantController.js
// Fluxo: autenticar → verificar permissões → buscar dados → filtrar → IA → resposta
const dataService  = require('../services/dataService');
const geminiService = require('../services/geminiService');
const { logAccess } = require('../middleware/logger');

// ─── POST /api/assistant/query ────────────────────────────────────────────────
exports.query = async (req, res) => {
  try {
    const { question } = req.body;
    const { sub, username, full_name, role, permissions } = req.user;

    // ── 1. Validar entrada ───────────────────────────────────────────────────
    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: 'A pergunta não pode estar vazia.' });
    }

    if (question.length > 600) {
      return res.status(400).json({ error: 'Pergunta muito longa (máximo 600 caracteres).' });
    }

    logAccess(sub, username, 'ASSISTANT_QUERY', '/assistant/query', true,
      `Role: ${role} | Query: "${question.slice(0, 60)}..."`);

    // ── 2. Buscar dados autorizados (RBAC) ───────────────────────────────────
    //    A IA NUNCA acessa o banco diretamente.
    //    O backend busca os dados e os entrega filtrados para a IA.
    const niveisEquip  = permissions.equipamentos;
    const niveisAlerta = permissions.alertas;

    const equipamentos = dataService.getEquipamentosByNiveis(niveisEquip);
    const alertas      = dataService.getAlertasByNiveis(niveisAlerta);

    // ── 3. Sanitizar dados conforme o papel ───────────────────────────────────
    const sanitizedEquipamentos = equipamentos.map(e => {
      if (role === 'tecnico') {
        // Técnico não vê custo operacional nem dados técnicos detalhados
        const { dados_tecnicos, custo_operacional, ...safe } = e;
        return safe;
      }
      return e;
    });

    // ── 4. Chamar IA com dados filtrados ─────────────────────────────────────
    //    A API key Gemini NUNCA é exposta ao frontend.
    const aiAnswer = await geminiService.queryAssistant({
      question,
      userRole:     role,
      userName:     full_name || username,
      equipamentos: sanitizedEquipamentos,
      alertas,
      permissions: {
        equipamentos: niveisEquip,
        alertas:      niveisAlerta,
      },
    });

    // ── 5. Retornar resposta ──────────────────────────────────────────────────
    res.json({
      answer: aiAnswer,
      metadata: {
        role,
        data_used: {
          equipamentos:    sanitizedEquipamentos.length,
          alertas:         alertas.length,
          niveis_equip:    niveisEquip,
          niveis_alertas:  niveisAlerta,
        },
        timestamp: new Date().toISOString(),
      },
    });

  } catch (err) {
    console.error('assistant query error:', err);
    res.status(500).json({ error: 'Erro ao processar consulta com a IA.' });
  }
};
