import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR || path.resolve("data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, "food.db"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('admin','equipe','cliente')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- Um restaurante = um cliente. settings: dados, visual, links, módulos, Wi-Fi, dados legais (JSON).
CREATE TABLE IF NOT EXISTS restaurants (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  custom_domain TEXT UNIQUE COLLATE NOCASE,
  domain_ok INTEGER NOT NULL DEFAULT 0,
  logo TEXT,
  cover TEXT,
  settings TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Restaurantes que cada usuário "cliente" pode acessar
CREATE TABLE IF NOT EXISTS restaurant_access (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, restaurant_id)
);

CREATE TABLE IF NOT EXISTS menu_categories (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  image TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_cat_rest ON menu_categories(restaurant_id, sort);
-- prices: [{label, price}] — sem label = preço único; lista vazia = "Consultar". tags: ["vegetariano", ...]
CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  subgroup TEXT,
  prices TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  image TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_item_cat ON menu_items(category_id, sort);
CREATE INDEX IF NOT EXISTS idx_item_rest ON menu_items(restaurant_id);

-- Base de clientes do restaurante (uma linha por telefone). Alimentada pelo Wi-Fi e, depois, por reservas e avaliações.
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  name TEXT NOT NULL,
  marketing INTEGER NOT NULL DEFAULT 0,
  marketing_at TEXT,
  sources TEXT NOT NULL DEFAULT '[]',
  visits INTEGER NOT NULL DEFAULT 1,
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (restaurant_id, phone)
);
-- Registro de cada aceite (prova do consentimento — LGPD art. 8º). Nunca é atualizado, só inserido.
CREATE TABLE IF NOT EXISTS consents (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  source TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  terms INTEGER NOT NULL,
  marketing INTEGER NOT NULL,
  version TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_consents_rest ON consents(restaurant_id, created_at);

-- Visitas e cliques. page: hub | menu | wifi. visitor: hash diário (IP+navegador), não identifica a pessoa.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  page TEXT NOT NULL,
  kind TEXT NOT NULL,
  target TEXT,
  label TEXT,
  day TEXT NOT NULL,
  ts INTEGER NOT NULL,
  device TEXT,
  referrer TEXT,
  utm_source TEXT,
  visitor TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_rest_day ON events(restaurant_id, day, kind);
`);

// Fase 3: reservas e log de mensagens
db.exec(`
-- Reservas: pedido do cliente → restaurante confirma ou recusa. status: pending | confirmed | declined | cancelled | seated | no_show
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  people INTEGER NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  reason TEXT,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_res_rest_date ON reservations(restaurant_id, date, time);
CREATE INDEX IF NOT EXISTS idx_res_status ON reservations(restaurant_id, status);
-- Mensagens de WhatsApp enviadas (ou que falharam) — para conferir no painel
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  reservation_id INTEGER REFERENCES reservations(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  phone TEXT NOT NULL,
  text TEXT NOT NULL,
  ok INTEGER NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Fase 4: avaliações internas (NPS)
db.exec(`
-- nps 0–10; ratings: {"comida":5,"atendimento":4,...} (1–5); status: new | seen | resolved
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  nps INTEGER NOT NULL,
  ratings TEXT NOT NULL DEFAULT '{}',
  comment TEXT,
  name TEXT,
  phone TEXT,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  note TEXT,
  google_clicked INTEGER NOT NULL DEFAULT 0,
  token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fb_rest ON feedback(restaurant_id, created_at);
`);

// Fase 5: anotação interna por cliente
if (!db.prepare("SELECT 1 FROM pragma_table_info('contacts') WHERE name = 'notes'").get()) db.exec("ALTER TABLE contacts ADD COLUMN notes TEXT");

// IA: cada chamada com tokens e custo estimado (US$)
db.exec(`
CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER REFERENCES restaurants(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  model TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_at ON ai_usage(created_at);
`);

// Links de acesso do restaurante (entrar sem senha). Cada link tem um usuário "cliente" próprio, sem senha conhecida.
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'via_link'").get()) db.exec("ALTER TABLE users ADD COLUMN via_link INTEGER NOT NULL DEFAULT 0");
db.exec(`
CREATE TABLE IF NOT EXISTS access_links (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_access_links_rest ON access_links(restaurant_id);
`);

// WhatsApp próprio do restaurante (instância na Evolution conectada por QR)
for (const [col, type] of [["wa_instance", "TEXT"], ["wa_number", "TEXT"]])
  if (!db.prepare("SELECT 1 FROM pragma_table_info('restaurants') WHERE name = ?").get(col)) db.exec(`ALTER TABLE restaurants ADD COLUMN ${col} ${type}`);

// Capa só para celular (quadrada)
if (!db.prepare("SELECT 1 FROM pragma_table_info('restaurants') WHERE name = 'cover_mobile'").get()) db.exec("ALTER TABLE restaurants ADD COLUMN cover_mobile TEXT");

// Marmita do dia: pedidos que o cliente monta na página /marmita e envia pelo WhatsApp do restaurante.
// items: [{size, price, qty, items:[...], extras:[{name,price}], notes}] · status: novo | feito | cancelado
db.exec(`
CREATE TABLE IF NOT EXISTS marmita_orders (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'entrega',
  address TEXT,
  payment TEXT,
  change_for REAL,
  items TEXT NOT NULL DEFAULT '[]',
  qty INTEGER NOT NULL DEFAULT 1,
  total REAL,
  status TEXT NOT NULL DEFAULT 'novo',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mm_rest_day ON marmita_orders(restaurant_id, day);
CREATE INDEX IF NOT EXISTS idx_mm_phone ON marmita_orders(restaurant_id, phone);
`);
// Endereço de entrega do cliente (o último informado)
// Link de acesso guardado criptografado: a agência pode copiar de novo depois (o login continua pelo hash)
if (!db.prepare("SELECT 1 FROM pragma_table_info('access_links') WHERE name = 'token_enc'").get()) db.exec("ALTER TABLE access_links ADD COLUMN token_enc TEXT");
// Rastreio completo de UTM (utm_source já existia)
for (const col of ["utm_medium", "utm_campaign", "utm_content"])
  if (!db.prepare("SELECT 1 FROM pragma_table_info('events') WHERE name = ?").get(col)) db.exec(`ALTER TABLE events ADD COLUMN ${col} TEXT`);
if (!db.prepare("SELECT 1 FROM pragma_table_info('contacts') WHERE name = 'address'").get()) db.exec("ALTER TABLE contacts ADD COLUMN address TEXT");

/* ---------- Marketplaces (iFood; depois 99Food e Keeta) ----------
   Uma conta = uma loja num marketplace, ligada a um restaurante. Os dados de cada plataforma são
   traduzidos para o mesmo formato (mkt_orders, mkt_payouts, mkt_reviews), para comparar canais lado a lado. */
db.exec(`
CREATE TABLE IF NOT EXISTS mkt_accounts (
  id INTEGER PRIMARY KEY,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,                 -- ifood | 99food | keeta
  external_id TEXT NOT NULL,              -- merchantId no marketplace
  name TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  backfilled INTEGER NOT NULL DEFAULT 0,  -- histórico inicial já baixado
  sync TEXT NOT NULL DEFAULT '{}',         -- {orders:{at,error}, payouts:{...}, reviews:{...}, kpis:{...}}
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform, external_id)
);
CREATE INDEX IF NOT EXISTS idx_mkt_acc_rest ON mkt_accounts(restaurant_id);

-- Pedido/venda já traduzido. Valores em R$. created_at em UTC; day/hour/weekday no horário de Brasília.
-- status: concluded | cancelled | open. delivery_by: platform | store | pickup | other.
-- discount_store = desconto bancado pela loja/rede; discount_platform = bancado pelo marketplace.
-- fees_* = valores positivos cobrados da loja. net = o que a loja recebe (saleBalance no iFood).
CREATE TABLE IF NOT EXISTS mkt_orders (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  short_id TEXT,
  created_at TEXT NOT NULL,
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  weekday INTEGER NOT NULL,               -- 0 = domingo
  status TEXT NOT NULL,
  raw_status TEXT,
  channel TEXT,
  delivery_by TEXT,
  payment TEXT,
  gross_items REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  service_fee REAL NOT NULL DEFAULT 0,
  discount_store REAL NOT NULL DEFAULT 0,
  discount_platform REAL NOT NULL DEFAULT 0,
  discount_other REAL NOT NULL DEFAULT 0,
  fee_commission REAL NOT NULL DEFAULT 0,
  fee_payment REAL NOT NULL DEFAULT 0,
  fee_delivery REAL NOT NULL DEFAULT 0,
  fee_other REAL NOT NULL DEFAULT 0,
  net REAL NOT NULL DEFAULT 0,
  cancel_reason TEXT,
  cancel_origin TEXT,
  entries TEXT NOT NULL DEFAULT '{}',     -- lançamentos financeiros originais {nome: valor}
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_mkt_ord_rest_day ON mkt_orders(restaurant_id, day);

-- Repasses (o dinheiro que cai na conta da loja)
CREATE TABLE IF NOT EXISTS mkt_payouts (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  type TEXT,
  status TEXT,
  amount REAL NOT NULL DEFAULT 0,
  payment_date TEXT,
  period_start TEXT,
  period_end TEXT,
  bank TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_mkt_pay_rest ON mkt_payouts(restaurant_id, payment_date);

CREATE TABLE IF NOT EXISTS mkt_reviews (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  day TEXT NOT NULL,
  score REAL,
  comment TEXT,
  customer TEXT,
  order_short_id TEXT,
  status TEXT,
  reply TEXT,
  replied_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_mkt_rev_rest ON mkt_reviews(restaurant_id, day);

-- Indicadores diários agregados que só o marketplace calcula (ex.: clientes novos x recorrentes do iFood Analytics).
-- data: {"new": {"orders": n, "gmv": v}, "returning": {...}}
CREATE TABLE IF NOT EXISTS mkt_daily (
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (account_id, day, kind)
);

-- Tokens de acesso dos apps de cada marketplace (evita pedir token novo a cada reinício: o iFood bloqueia excesso)
CREATE TABLE IF NOT EXISTS mkt_tokens (
  app TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
`);

// iFood: conta de teste/homologação (manda o header x-request-homologation em Financeiro e Analytics)
if (!db.prepare("SELECT 1 FROM pragma_table_info('mkt_accounts') WHERE name = 'homolog'").get()) db.exec("ALTER TABLE mkt_accounts ADD COLUMN homolog INTEGER NOT NULL DEFAULT 0");
// Quem é o responsável pelo pagamento (iFood ou loja) — mostrado na lista de vendas
if (!db.prepare("SELECT 1 FROM pragma_table_info('mkt_orders') WHERE name = 'payment_liability'").get()) db.exec("ALTER TABLE mkt_orders ADD COLUMN payment_liability TEXT");
db.exec(`
-- Eventos financeiros (cada lançamento que mexe ou não no repasse). value com sinal: + entra para a loja, − sai.
CREATE TABLE IF NOT EXISTS mkt_fin_events (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL,
  ukey TEXT NOT NULL,                     -- chave estável montada dos campos (a API não manda id)
  name TEXT, description TEXT, trigger TEXT, product TEXT,
  at TEXT, day TEXT, competence TEXT, period_start TEXT, period_end TEXT,
  ref_type TEXT, ref_id TEXT, ref_date TEXT,
  transfer_impact INTEGER NOT NULL DEFAULT 0,
  value REAL NOT NULL DEFAULT 0, base_value REAL,
  expected_date TEXT, payment_method TEXT, liability TEXT,
  UNIQUE (account_id, ukey)
);
CREATE INDEX IF NOT EXISTS idx_mkt_fe_rest ON mkt_fin_events(restaurant_id, day);
-- Arquivos de conciliação pedidos sob demanda (um por mês de competência)
CREATE TABLE IF NOT EXISTS mkt_reconciliations (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES mkt_accounts(id) ON DELETE CASCADE,
  competence TEXT NOT NULL,
  request_id TEXT,
  status TEXT NOT NULL DEFAULT 'requested',   -- requested | created | enqueue | processed | error
  file TEXT,                                  -- arquivo salvo em DATA_DIR/reconciliations
  error TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, competence)
);
-- Registro das chamadas aos marketplaces (sem token nem segredo), para depurar e mostrar na homologação
CREATE TABLE IF NOT EXISTS mkt_logs (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  platform TEXT, app TEXT, method TEXT, path TEXT, status INTEGER, ms INTEGER, error TEXT
);
CREATE INDEX IF NOT EXISTS idx_mkt_logs_at ON mkt_logs(at);
`);
