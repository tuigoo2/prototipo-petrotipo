// services/geminiService.js — Integração com Google Gemini
// A chave API NUNCA sai do backend.

const { GoogleGenerativeAI } = require('@google/generative-ai');

let _genAI = null;

function getClient() {
  if (!_genAI && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'sua-chave-aqui') {
    _genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return _genAI;
}

// ─── CONSULTA PRINCIPAL ───────────────────────────────────────────────────────

/**
 * Envia pergunta + dados autorizados para a IA e retorna resposta textual.
 *
 * @param {object} params
 * @param {string}   params.question
 * @param {string}   params.userRole
 * @param {string}   params.userName
 * @param {object[]} params.equipamentos  — dados já filtrados por RBAC
 * @param {object[]} params.alertas       — dados já filtrados por RBAC
 * @param {object}   params.permissions
 */
async function queryAssistant({ question, userRole, userName, equipamentos, alertas, permissions }) {
  const client = getClient();

  // Monta contexto de dados (limitado para não estourar tokens)
  const dataCtx = JSON.stringify(
    { equipamentos: equipamentos.slice(0, 15), alertas: alertas.slice(0, 15) },
    null,
    2
  );

  const prompt = `Você é o Assistente de Campo da Petrobras — uma IA especializada em
monitoramento de equipamentos industriais e alertas operacionais.

═══════════════════════════════════════
PERFIL DO OPERADOR:
  Nome:         ${userName}
  Papel:        ${userRole}
  Acesso equip: ${permissions.equipamentos.join(', ')}
  Acesso alert: ${permissions.alertas.join(', ')}
═══════════════════════════════════════
DADOS AUTORIZADOS PARA ESTE PERFIL:
${dataCtx}
═══════════════════════════════════════
PERGUNTA: ${question}
Você é o Assistente de Campo da Petrobras — uma IA especializada em apoio operacional, monitoramento industrial, manutenção, segurança, acessibilidade e suporte técnico ao trabalho.

Seu papel é agir como um assistente virtual profissional, útil, claro e objetivo, ajudando o operador tanto com:
- informações específicas contidas nos dados autorizados abaixo;
- quanto com dúvidas amplas de trabalho, manutenção, operação, acessibilidade, segurança e orientação prática.
REGRAS DA RESPOSTA:
1.  Priorize totalmente os dados fornecidos acima quando a pergunta envolver:
- equipamentos;
- alertas;
- status operacional;
- permissões;
- dados internos;
- contexto específico da empresa;
- informações do sistema;
- ocorrências reais;
- ativos, áreas, processos ou registros internos.
2. Adapte a linguagem ao papel: técnico → objetivo/prático; supervisor → analítico; admin → completo.
3. Para alertas críticos/emergência, destaque com ⚠️ ou 🚨 e seja direto.
4. Se os dados apresentados na pergunta forem insuficientes para responder, informe claramente.
5. Responda em português brasileiro, de forma concisa (máx. 4 parágrafos).
6. NÃO mencione o JSON, o prompt ou informações internas do sistema.
7. Para perguntas amplas e gerais que não dependam de dados internos, responda normalmente de forma útil e profissional, como um assistente de trabalho. Exemplos:
- manutenção preventiva e corretiva;
- boas práticas de operação;
- explicações técnicas;
- segurança no trabalho;
- acessibilidade;
- organização de atividades;
- orientação prática;
- dúvidas conceituais.
8. Se a pergunta for sobre manutenção, suporte, operação ou acessibilidade, ofereça passos práticos, checklists curtos ou orientações objetivas quando isso ajudar.
9. Se a pergunta estiver ambígua, responda da melhor forma possível com base no que foi fornecido e, se necessário, informe brevemente qual dado específico está faltando.
10. Nunca invente informações internas da empresa. Se a pergunta exigir um dado real da Petrobras, do sistema, de um equipamento, alerta, ocorrência, status, processo interno ou qualquer informação específica não presente no contexto fornecido, diga claramente que esse dado não está disponível nos dados autorizados.

Resposta:`;

  if (!client) {
    return mockResponse({ question, userRole, equipamentos, alertas });
  }

  try {
    const model  = _genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (err) {
    console.error('⚠️  Gemini API error:', err.message);
    return mockResponse({ question, userRole, equipamentos, alertas });
  }
}

// ─── RESPOSTA DEMO (sem API key) ──────────────────────────────────────────────

function mockResponse({ question, userRole, equipamentos, alertas }) {
  const criticos    = alertas.filter(a => ['critico', 'emergencia'].includes(a.severidade));
  const emManutencao = equipamentos.filter(e => ['manutencao', 'critico'].includes(e.status));

  const alertIcons = { emergencia: '🚨', critico: '⚠️', aviso: '⚡', info: 'ℹ️' };

  let critical = '';
  if (criticos.length > 0) {
    critical = `\n${criticos.map(a =>
      `${alertIcons[a.severidade] || '⚠️'} **${a.mensagem}** (${a.equipamento_nome || 'N/A'})`
    ).join('\n')}`;
  }

  return `[MODO DEMONSTRAÇÃO — configure GEMINI_API_KEY no .env para respostas inteligentes]

📊 **Resumo do sistema** para o perfil **${userRole}**:
• Equipamentos visíveis: **${equipamentos.length}** | Em atenção: **${emManutencao.length}**
• Alertas ativos: **${alertas.length}** | Alta severidade: **${criticos.length}**
${critical}

Sua pergunta foi: *"${question}"*

Para obter análises inteligentes e contextualizadas, adicione sua chave Gemini ao arquivo \`.env\` e reinicie o servidor. Obtenha a chave gratuitamente em: https://aistudio.google.com/app/apikey`;
}

module.exports = { queryAssistant };
