// database/init.js — Cria tabelas e popula dados de exemplo
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'corporate.db');

console.log('🔧 Inicializando banco de dados...');
console.log(`📁 Caminho: ${DB_PATH}`);

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── CRIAÇÃO DAS TABELAS ─────────────────────────────────────────────────────

db.exec(`
  -- Usuários do sistema
  CREATE TABLE IF NOT EXISTS users (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    username         TEXT    UNIQUE NOT NULL,
    password_hash    TEXT    NOT NULL,
    role             TEXT    NOT NULL CHECK(role IN ('tecnico', 'supervisor', 'admin')),
    full_name        TEXT    NOT NULL,
    email            TEXT,
    active           INTEGER DEFAULT 1,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login       DATETIME
  );

  -- Equipamentos industriais
  CREATE TABLE IF NOT EXISTS equipamentos (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    nome                TEXT    NOT NULL,
    tipo                TEXT    NOT NULL,
    localizacao         TEXT    NOT NULL,
    status              TEXT    NOT NULL CHECK(status IN ('operacional','manutencao','critico','inativo')),
    ultima_inspecao     DATE,
    proximo_manutencao  DATE,
    pressao_atual       REAL,
    temperatura_atual   REAL,
    nivel_sensibilidade TEXT    NOT NULL CHECK(nivel_sensibilidade IN ('basico','intermediario','restrito')),
    dados_tecnicos      TEXT,
    custo_operacional   REAL,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Alertas operacionais
  CREATE TABLE IF NOT EXISTS alertas (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    equipamento_id      INTEGER REFERENCES equipamentos(id),
    tipo                TEXT    NOT NULL,
    severidade          TEXT    NOT NULL CHECK(severidade IN ('info','aviso','critico','emergencia')),
    mensagem            TEXT    NOT NULL,
    detalhes            TEXT,
    nivel_sensibilidade TEXT    NOT NULL CHECK(nivel_sensibilidade IN ('basico','intermediario','restrito')),
    resolvido           INTEGER DEFAULT 0,
    criado_em           DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolvido_em        DATETIME
  );

  -- Logs de acesso (auditoria)
  CREATE TABLE IF NOT EXISTS access_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER,
    username    TEXT,
    action      TEXT    NOT NULL,
    resource    TEXT,
    allowed     INTEGER NOT NULL,
    ip_address  TEXT,
    details     TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

console.log('✅ Tabelas criadas!');

// ─── SEED: USUÁRIOS ──────────────────────────────────────────────────────────

const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (username, password_hash, role, full_name, email)
  VALUES (?, ?, ?, ?, ?)
`);

const users = [
  ['admin',       'Admin@123',      'admin',      'Administrador Sistema',  'admin@petrobras.com'],
  ['supervisor1', 'Supervisor@123', 'supervisor', 'Carlos Eduardo Silva',   'carlos.silva@petrobras.com'],
  ['tecnico1',    'Tecnico@123',    'tecnico',    'João Pedro Santos',      'joao.santos@petrobras.com'],
];

for (const [username, pass, role, fullName, email] of users) {
  const hash = bcrypt.hashSync(pass, 12);
  insertUser.run(username, hash, role, fullName, email);
}

console.log('✅ Usuários criados!');

// ─── SEED: EQUIPAMENTOS ──────────────────────────────────────────────────────

const insertEquip = db.prepare(`
  INSERT OR IGNORE INTO equipamentos
    (nome, tipo, localizacao, status, ultima_inspecao, proximo_manutencao,
     pressao_atual, temperatura_atual, nivel_sensibilidade, dados_tecnicos, custo_operacional)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const equipamentos = [
  // Nível BÁSICO — visível para todos
  ['Bomba B-101',    'Bomba Centrífuga',      'Plataforma P-36', 'operacional', '2024-12-01', '2025-03-01', 120.5,  65.3, 'basico',        'Modelo XP-500, série 2021',            15000],
  ['Compressor C-205','Compressor de Gás',    'Plataforma P-36', 'manutencao',  '2024-11-15', '2025-01-15',  85.2,  72.1, 'basico',        'Modelo ZK-300, série 2019',            28000],
  ['Separador S-401','Separador Trifásico',   'Refinaria REDUC', 'operacional', '2025-01-05', '2025-06-05',  35.5,  55.0, 'basico',        'Capacidade 50.000 bbl/dia',            22000],
  // Nível INTERMEDIÁRIO — supervisor e admin
  ['Válvula V-301',  'Válvula de Segurança',  'Refinaria REDUC', 'critico',     '2024-10-20', '2024-12-20', 200.8,  95.6, 'intermediario', 'Série 4X-SAFETY, pressão máx 250 bar', 8500],
  ['Turbina T-102',  'Turbina a Gás',         'Plataforma P-52', 'operacional', '2025-01-10', '2025-07-10',  45.0, 180.2, 'intermediario', 'GE LM2500, potência 25 MW, rend. 37%', 95000],
  // Nível RESTRITO — apenas admin
  ['Reator R-501',   'Reator Catalítico',     'Refinaria REVAP', 'operacional', '2024-09-01', '2025-03-01', 310.0, 420.5, 'restrito',      'CONFIDENCIAL – Dados de processo proprietário – P&ID Rev.14', 450000],
];

for (const row of equipamentos) insertEquip.run(...row);

console.log('✅ Equipamentos criados!');

// ─── SEED: ALERTAS ───────────────────────────────────────────────────────────

const insertAlerta = db.prepare(`
  INSERT OR IGNORE INTO alertas
    (equipamento_id, tipo, severidade, mensagem, detalhes, nivel_sensibilidade)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const alertas = [
  // Básico
  [1, 'Pressão',    'aviso',     'Pressão acima do normal na Bomba B-101',
   'Pressão registrada: 120,5 bar (limite: 115 bar). Monitorar nas próximas 2 h.', 'basico'],

  [2, 'Manutenção', 'info',      'Compressor C-205 em manutenção programada',
   'Manutenção preventiva em andamento. Previsão de retorno: 48 h.', 'basico'],

  [1, 'Operacional','info',      'Próxima manutenção preventiva da Bomba B-101 agendada',
   'Equipe técnica deve ser preparada até 25/02/2025.', 'basico'],

  // Intermediário
  [4, 'Temperatura','critico',   'Temperatura crítica na Válvula V-301',
   'Temperatura: 95,6 °C (limite: 90 °C). Ação imediata necessária!', 'intermediario'],

  [5, 'Vibração',   'aviso',     'Vibração anormal detectada na Turbina T-102',
   'Nível: 8,5 mm/s (limite: 7,1 mm/s). Inspeção técnica recomendada.', 'intermediario'],

  // Restrito
  [6, 'Processo',   'emergencia','ALERTA CRÍTICO: Anomalia detectada no Reator R-501',
   'ACESSO RESTRITO – Contatar gerência imediatamente. Protocolo de emergência P-7 ativado.', 'restrito'],
];

for (const row of alertas) insertAlerta.run(...row);

console.log('✅ Alertas criados!');
console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🎉 Banco de dados pronto para uso!');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('\n👤 Usuários disponíveis para teste:');
console.log('   • admin       / Admin@123       (admin)');
console.log('   • supervisor1 / Supervisor@123  (supervisor)');
console.log('   • tecnico1    / Tecnico@123     (tecnico)');
console.log('\n🔐 Lembre-se: o código MFA aparece no console do backend durante o login.\n');

db.close();
