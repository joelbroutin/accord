-- Accord : schéma multi-ateliers

CREATE TABLE ateliers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  settings TEXT NOT NULL,              -- JSON : apparence et tarifs
  is_demo INTEGER NOT NULL DEFAULT 0,
  next_request INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  atelier_id TEXT NOT NULL REFERENCES ateliers(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('pro', 'client')),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (atelier_id, role, email)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE materials (
  id TEXT PRIMARY KEY,
  atelier_id TEXT NOT NULL REFERENCES ateliers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  note TEXT NOT NULL CHECK (note IN ('tete', 'coeur', 'fond')),
  tenacity REAL NOT NULL,
  impact INTEGER NOT NULL,
  price REAL NOT NULL,
  ifra REAL,                           -- % maximum dans le produit fini, d'après le certificat fournisseur
  description TEXT NOT NULL DEFAULT '',
  in_stock INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX materials_atelier ON materials(atelier_id);

CREATE TABLE formulas (
  id TEXT PRIMARY KEY,
  atelier_id TEXT NOT NULL REFERENCES ateliers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  items TEXT NOT NULL,                 -- JSON [{ materialId, drops }]
  concentration TEXT NOT NULL,
  bottle INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX formulas_user ON formulas(user_id);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  atelier_id TEXT NOT NULL REFERENCES ateliers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  formula_name TEXT NOT NULL,
  lines TEXT NOT NULL,                 -- JSON : copie figée des matières et des parts au moment de la demande
  concentration TEXT NOT NULL,         -- JSON { id, label, pct }
  bottle INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  unit_cost REAL NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'nouvelle',
  pro_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (atelier_id, number)
);
CREATE INDEX requests_atelier ON requests(atelier_id, created_at);

CREATE TABLE usage (
  key TEXT PRIMARY KEY,                -- ex. "signup:203.0.113.4:2026-12-15"
  count INTEGER NOT NULL
);
