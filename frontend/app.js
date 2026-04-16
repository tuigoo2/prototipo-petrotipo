// app.js — Lógica principal do frontend (óculos inteligentes / HUD)
// Regras fundamentais:
//   ✓ NUNCA acessa o banco diretamente
//   ✓ Toda comunicação é via API autenticada com JWT
//   ✓ API key do Gemini NUNCA é exposta aqui

'use strict';

// ─── ESTADO GLOBAL ────────────────────────────────────────────────────────────
const State = {
  token:       null,
  user:        null,
  tokenExpiry: null,
  equipamentos: [],
  alertas:     [],
};

// ─── INICIALIZAÇÃO ────────────────────────────────────────────────────────────
(function init() {
  const token = sessionStorage.getItem('access_token');
  const user  = (() => {
    try { return JSON.parse(sessionStorage.getItem('user_data')); } catch { return null; }
  })();

  if (!token || !user) {
    window.location.href = '/';
    return;
  }

  // Verifica se token ainda é válido (decodifica sem verificar assinatura)
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (Date.now() / 1000 > payload.exp) {
      showToast('Sessão expirada. Faça login novamente.', 'error');
      setTimeout(() => { window.location.href = '/'; }, 1500);
      return;
    }
    State.token       = token;
    State.user        = user;
    State.tokenExpiry = payload.exp;
  } catch {
    window.location.href = '/';
    return;
  }

  setupUI();
  setupClock();
  setupTokenTimer();
  setupInputAutoResize();
  loadData();
})();

// ─── CONFIGURAR UI ────────────────────────────────────────────────────────────
function setupUI() {
  const { user } = State;

  // Topbar
  document.getElementById('userFullName').textContent = user.full_name || user.username;
  const badgeClass = { admin: 'badge-admin', supervisor: 'badge-supervisor', tecnico: 'badge-tecnico' }[user.role] || '';
  document.getElementById('userBadge').innerHTML =
    `<span class="badge ${badgeClass}">${user.role.toUpperCase()}</span>`;

  // Sidebar
  document.getElementById('sUserName').textContent  = user.username;
  document.getElementById('sUserRole').textContent  = user.role.toUpperCase();
  document.getElementById('sUserLevel').textContent =
    user.role === 'admin' ? 'TOTAL' : user.role === 'supervisor' ? 'INTERMEDIÁRIO' : 'BÁSICO';

  // Permissões RBAC
  const PERMS = {
    tecnico:    [
      { icon: '✓', text: 'Equipamentos básicos', ok: true },
      { icon: '✓', text: 'Alertas básicos', ok: true },
      { icon: '✕', text: 'Dados técnicos detalhados', ok: false },
      { icon: '✕', text: 'Dados intermediários', ok: false },
      { icon: '✕', text: 'Dados restritos', ok: false },
    ],
    supervisor: [
      { icon: '✓', text: 'Equipamentos básicos', ok: true },
      { icon: '✓', text: 'Alertas básicos', ok: true },
      { icon: '✓', text: 'Dados técnicos e intermediários', ok: true },
      { icon: '✕', text: 'Dados restritos', ok: false },
    ],
    admin: [
      { icon: '✓', text: 'Equipamentos básicos', ok: true },
      { icon: '✓', text: 'Dados intermediários', ok: true },
      { icon: '✓', text: 'Dados restritos', ok: true },
      { icon: '✓', text: 'Acesso total ao sistema', ok: true },
    ],
  };

  const permList = document.getElementById('permList');
  permList.innerHTML = (PERMS[user.role] || []).map(p => `
    <div class="perm-item">
      <span class="perm-icon ${p.ok ? '' : 'denied'}">${p.icon}</span>
      <span>${p.text}</span>
    </div>
  `).join('');

  // Exemplos de queries por papel
  const EXAMPLES = {
    tecnico: [
      'Quais equipamentos precisam de manutenção?',
      'Há alertas ativos agora?',
      'Status da Bomba B-101?',
    ],
    supervisor: [
      'Analise os alertas críticos ativos.',
      'Quais equipamentos apresentam anomalias?',
      'Resumo das temperaturas críticas.',
    ],
    admin: [
      'Relatório completo de todos os equipamentos.',
      'Há alertas de emergência no sistema?',
      'Status do Reator R-501 e custos operacionais.',
    ],
  };

  document.getElementById('exampleQueries').innerHTML =
    (EXAMPLES[user.role] || []).map(q =>
      `<div class="example-query" onclick="useExample(this)">${q}</div>`
    ).join('');
}

// ─── RELÓGIO ──────────────────────────────────────────────────────────────────
function setupClock() {
  function tick() {
    document.getElementById('topClock').textContent =
      new Date().toLocaleTimeString('pt-BR');
  }
  setInterval(tick, 1000);
  tick();
}

// ─── TIMER DO TOKEN ───────────────────────────────────────────────────────────
function setupTokenTimer() {
  const el = document.getElementById('tokenTimer');

  function update() {
    const remaining = Math.max(0, State.tokenExpiry - Date.now() / 1000);
    const m = String(Math.floor(remaining / 60)).padStart(2, '0');
    const s = String(Math.floor(remaining % 60)).padStart(2, '0');

    el.textContent = `TOKEN: ${m}:${s}`;

    if (remaining <= 0) {
      el.className = 'token-timer danger';
      el.textContent = 'TOKEN EXPIRADO';
      showToast('⚠ Token expirado. Redirecionando para login...', 'warn');
      setTimeout(() => {
        sessionStorage.clear();
        window.location.href = '/';
      }, 2000);
    } else if (remaining <= 60) {
      el.className = 'token-timer danger';
    } else if (remaining <= 120) {
      el.className = 'token-timer warn';
    } else {
      el.className = 'token-timer ok';
    }
  }

  setInterval(update, 1000);
  update();
}

// ─── AUTO-RESIZE DO TEXTAREA ──────────────────────────────────────────────────
function setupInputAutoResize() {
  const ta = document.getElementById('questionInput');

  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
  });

  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuery();
    }
  });
}

// ─── CARREGAR DADOS DA API ────────────────────────────────────────────────────
async function loadData() {
  try {
    const [equipRes, alertRes] = await Promise.all([
      apiGet('/api/dados/equipamentos'),
      apiGet('/api/dados/alertas'),
    ]);

    State.equipamentos = equipRes.data || [];
    State.alertas      = alertRes.data || [];

    renderSummary();
    renderEquipamentos();
    renderAlertas();

  } catch (err) {
    console.error('loadData error:', err);
    showToast('Erro ao carregar dados: ' + err.message, 'error');
  }
}

// ─── RENDER: RESUMO ───────────────────────────────────────────────────────────
function renderSummary() {
  const { equipamentos, alertas } = State;
  const criticos = alertas.filter(a => ['critico','emergencia'].includes(a.severidade));
  const manut    = equipamentos.filter(e => ['manutencao','critico'].includes(e.status));

  document.getElementById('countEquip').textContent   = equipamentos.length;
  document.getElementById('countAlertas').textContent = alertas.length;
  document.getElementById('countCritico').textContent = criticos.length;
  document.getElementById('countManut').textContent   = manut.length;

  // Destaca números críticos
  if (criticos.length > 0) {
    document.getElementById('countCritico').style.color = 'var(--red)';
    document.getElementById('countCritico').style.textShadow = '0 0 8px var(--red)';
  }
}

// ─── RENDER: EQUIPAMENTOS ─────────────────────────────────────────────────────
function renderEquipamentos() {
  const container = document.getElementById('equipList');

  if (!State.equipamentos.length) {
    container.innerHTML = '<div style="font-family:var(--font-data);font-size:11px;color:var(--text);padding:8px;text-align:center;">Nenhum equipamento disponível para seu perfil.</div>';
    return;
  }

  const STATUS_LABEL = {
    operacional: 'OPER',
    manutencao:  'MNUT',
    critico:     'CRIT',
    inativo:     'INAT',
  };
  const STATUS_COLOR = {
    operacional: 'var(--green)',
    manutencao:  'var(--amber)',
    critico:     'var(--red)',
    inativo:     'rgba(138,184,212,0.4)',
  };

  container.innerHTML = State.equipamentos.map(e => `
    <div class="data-card ${e.status}">
      <div class="data-card-name">${e.nome}</div>
      <div class="data-card-meta">
        <span>${e.localizacao}</span>
        <span style="color:${STATUS_COLOR[e.status]};font-weight:bold;">${STATUS_LABEL[e.status] || e.status}</span>
      </div>
      ${e.pressao_atual ? `<div style="color:var(--text);font-size:10px;margin-top:4px;">P: ${e.pressao_atual} bar · T: ${e.temperatura_atual}°C</div>` : ''}
    </div>
  `).join('');
}

// ─── RENDER: ALERTAS ──────────────────────────────────────────────────────────
function renderAlertas() {
  const container = document.getElementById('alertList');

  if (!State.alertas.length) {
    container.innerHTML = '<div style="font-family:var(--font-data);font-size:11px;color:var(--green);padding:8px;text-align:center;">✓ Nenhum alerta ativo.</div>';
    return;
  }

  container.innerHTML = State.alertas.map(a => `
    <div class="data-card ${a.resolvido ? '' : a.severidade}">
      <div class="data-card-name" style="display:flex;align-items:center;gap:8px;justify-content:space-between;">
        <span>${a.equipamento_nome || 'Sistema'}</span>
        <span class="severity-badge ${a.severidade}">${a.severidade.toUpperCase()}</span>
      </div>
      <div style="color:var(--text-hi);font-size:11px;margin-top:4px;line-height:1.4;">${a.mensagem}</div>
      <div style="color:var(--text);font-size:10px;margin-top:4px;">${formatDate(a.criado_em)}</div>
    </div>
  `).join('');
}

// ─── ENVIAR QUERY PARA IA ─────────────────────────────────────────────────────
async function sendQuery() {
  const input = document.getElementById('questionInput');
  const question = input.value.trim();

  if (!question) return;

  // Esconde boas-vindas
  const welcome = document.getElementById('welcomeMsg');
  if (welcome) welcome.style.display = 'none';

  // Exibe pergunta do usuário
  appendMessage('user', question);
  input.value = '';
  input.style.height = 'auto';

  // Exibe loader "pensando"
  const thinkingId = appendThinking();

  const btn = document.getElementById('sendBtn');
  btn.disabled = true;

  try {
    const res = await apiPost('/api/assistant/query', { question });
    removeThinking(thinkingId);
    appendMessage('ai', res.answer, res.metadata);
  } catch (err) {
    removeThinking(thinkingId);

    if (err.code === 'TOKEN_EXPIRED') {
      appendMessage('ai', '⚠ Sua sessão expirou. Por favor, faça login novamente.', null, true);
      setTimeout(() => { sessionStorage.clear(); window.location.href = '/'; }, 2500);
    } else if (err.code === 'FORBIDDEN') {
      appendMessage('ai',
        `🚫 Acesso negado para este recurso.\n\nSeu perfil **${State.user.role}** não possui permissão para esta consulta.`,
        null, true
      );
    } else {
      appendMessage('ai', '✕ Erro ao processar consulta: ' + (err.message || 'Erro desconhecido.'), null, true);
    }
  } finally {
    btn.disabled = false;
    scrollToBottom();
  }
}

// ─── FUNÇÕES DE CHAT ──────────────────────────────────────────────────────────
let _thinkingCounter = 0;

function appendMessage(role, text, metadata, isError = false) {
  const container = document.getElementById('chatMessages');
  const now = new Date().toLocaleTimeString('pt-BR');

  const div = document.createElement('div');
  div.className = `message ${role}`;

  const isUser = role === 'user';
  const label  = isUser
    ? `▸ ${State.user.full_name || State.user.username}`
    : `◂ ASSISTENTE IA`;

  // Formata markdown simples (negrito e quebras)
  const formatted = formatText(text);

  let metaHtml = '';
  if (metadata && !isUser) {
    const d = metadata.data_used;
    metaHtml = `
      <div class="meta-chips">
        <span class="meta-chip">📊 ${d.equipamentos} equip.</span>
        <span class="meta-chip">🚨 ${d.alertas} alertas</span>
        <span class="meta-chip">🔑 ${metadata.role.toUpperCase()}</span>
        <span class="meta-chip">🕐 ${now}</span>
      </div>`;
  }

  div.innerHTML = `
    <div class="message-header">${label} · ${now}</div>
    <div class="message-bubble ${isError ? 'style="border-color:rgba(255,51,85,0.3);"' : ''}">
      ${formatted}
      ${metaHtml}
    </div>`;

  container.appendChild(div);
  scrollToBottom();
  return div;
}

function appendThinking() {
  const id = 'thinking-' + (++_thinkingCounter);
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'message ai';
  div.id = id;
  div.innerHTML = `
    <div class="message-header">◂ ASSISTENTE IA</div>
    <div class="thinking">
      <div class="thinking-dots"><span></span><span></span><span></span></div>
      PROCESSANDO CONSULTA...
    </div>`;
  container.appendChild(div);
  scrollToBottom();
  return id;
}

function removeThinking(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function scrollToBottom() {
  const el = document.getElementById('chatMessages');
  el.scrollTop = el.scrollHeight;
}

// ─── EXEMPLO DE QUERY ─────────────────────────────────────────────────────────
function useExample(el) {
  const input = document.getElementById('questionInput');
  input.value = el.textContent;
  input.focus();
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 120) + 'px';
}

// ─── LOGOUT ───────────────────────────────────────────────────────────────────
async function logout() {
  try {
    await apiPost('/api/auth/logout', {});
  } catch (_) { /* ignora erros de logout */ }
  sessionStorage.clear();
  window.location.href = '/';
}

// ─── API HELPERS ──────────────────────────────────────────────────────────────
async function apiGet(url) {
  const res = await fetch(url, {
    headers: {
      'Authorization': 'Bearer ' + State.token,
      'Content-Type':  'application/json',
    },
  });
  return handleResponse(res);
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + State.token,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify(body),
  });
  return handleResponse(res);
}

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err    = new Error(data.error || `HTTP ${res.status}`);
    err.code     = data.code;
    err.status   = res.status;
    throw err;
  }
  return data;
}

// ─── TOAST ────────────────────────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const div       = document.createElement('div');
  div.className   = `toast ${type}`;
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => div.remove(), 3200);
}

// ─── UTILITÁRIOS ──────────────────────────────────────────────────────────────
function formatDate(str) {
  if (!str) return '—';
  try {
    return new Date(str).toLocaleString('pt-BR');
  } catch { return str; }
}

function formatText(text) {
  // Sanitiza HTML básico e formata markdown simples
  const safe = text
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;');

  return safe
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code style="font-family:var(--font-data);font-size:12px;background:rgba(0,212,255,0.08);padding:1px 5px;border-radius:2px;">$1</code>')
    .replace(/\n/g, '<br/>');
}

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

// ─── RECONHECIMENTO DE VOZ POR MICROFONE ──────────────────────────────────────
let recognition = null;
let isListening = false;

const SpeechRecognitionAPI =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

function initVoiceRecognition() {
  if (!SpeechRecognitionAPI) {
    console.warn('Reconhecimento de voz não suportado neste navegador.');
    const btn = document.querySelector('#voiceBtn');
    if (btn) {
      btn.title = 'Reconhecimento de voz não suportado neste navegador';
      btn.style.opacity = '0.4';
      btn.style.cursor = 'not-allowed';
    }
    return null;
  }

  recognition = new SpeechRecognitionAPI();
  recognition.lang            = 'pt-BR';
  recognition.interimResults  = true;   // resultados intermediários para feedback visual
  recognition.maxAlternatives = 1;
  recognition.continuous      = false;

  recognition.onstart = () => {
    isListening = true;
    setVoiceListening(true);
    updateVoiceStatus('OUVINDO...');
  };

  recognition.onresult = (event) => {
    const input = document.querySelector('#questionInput');
    let interim = '';
    let final   = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        final += t;
      } else {
        interim += t;
      }
    }

    // Mostra texto provisório em tempo real
    if (input) {
      input.value = final || interim;
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    }

    // Quando tiver resultado final, envia automaticamente
    if (final) {
      updateVoiceStatus('ENVIANDO...');
      sendQuery();
    }
  };

  recognition.onerror = (event) => {
    console.error('Erro no reconhecimento de voz:', event.error);
    isListening = false;
    setVoiceListening(false);

    const msgs = {
      'not-allowed'       : 'Permissão de microfone negada. Habilite nas configurações do navegador.',
      'no-speech'         : 'Nenhuma fala detectada. Tente novamente.',
      'audio-capture'     : 'Microfone não encontrado.',
      'network'           : 'Erro de rede no reconhecimento de voz.',
      'aborted'           : 'Reconhecimento cancelado.',
    };
    const msg = msgs[event.error] || `Erro: ${event.error}`;
    updateVoiceStatus('ERRO');
    showToast(msg, 'error');
  };

  recognition.onend = () => {
    isListening = false;
    setVoiceListening(false);
    updateVoiceStatus('MIC');
  };

  return recognition;
}

function startVoiceRecognition() {
  if (!SpeechRecognitionAPI) {
    showToast('Reconhecimento de voz não suportado neste navegador. Use Chrome ou Edge.', 'error');
    return;
  }

  if (isListening) {
    // Cancela se já estiver ouvindo
    recognition && recognition.stop();
    return;
  }

  if (!recognition) {
    recognition = initVoiceRecognition();
  }

  if (!recognition) return;

  try {
    recognition.start();
  } catch (e) {
    console.error('Falha ao iniciar reconhecimento de voz:', e);
    showToast('Não foi possível acessar o microfone.', 'error');
  }
}

function updateVoiceStatus(text) {
  const status = document.querySelector('#voiceStatus');
  if (status) status.textContent = text;
}

function setVoiceListening(active) {
  const btn = document.querySelector('#voiceBtn');
  if (!btn) return;
  if (active) {
    btn.classList.add('voice-btn--listening');
    btn.title = 'Clique para parar de ouvir';
  } else {
    btn.classList.remove('voice-btn--listening');
    btn.title = 'Pesquisar por voz (microfone)';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initVoiceRecognition();

  const voiceBtn = document.querySelector('#voiceBtn');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      startVoiceRecognition();
    });
  }
});