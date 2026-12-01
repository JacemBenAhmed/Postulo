import { DatabaseSync } from 'node:sqlite';

/**
 * SQLite through Node's built-in `node:sqlite` — no native module to install.
 * Migrations are plain SQL, applied in order, each exactly once.
 */
const MIGRATIONS: string[] = [
  /* 1: accounts, sessions, per-user API keys */ `
  CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token_hash   TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at   TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE api_keys (
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider       TEXT NOT NULL,
    ciphertext     BLOB NOT NULL,
    iv             BLOB NOT NULL,
    tag            BLOB NOT NULL,
    last4          TEXT NOT NULL,
    status         TEXT NOT NULL,
    status_message TEXT,
    checked_at     TEXT,
    updated_at     TEXT NOT NULL,
    PRIMARY KEY (user_id, provider)
  );`,
  /* 2: company & recruiter research history */ `
  CREATE TABLE research (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company     TEXT NOT NULL,
    role        TEXT,
    result_json TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX research_user ON research(user_id, created_at);`,
  /* 3: CVs (LaTeX source per user) */ `
  CREATE TABLE cvs (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    source     TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX cvs_user ON cvs(user_id, updated_at);`,
  /* 4: applications (tracker), profile, emails and email examples */ `
  CREATE TABLE applications (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company         TEXT NOT NULL,
    role            TEXT NOT NULL,
    location        TEXT,
    job_url         TEXT,
    job_description TEXT,
    language        TEXT,
    status          TEXT NOT NULL DEFAULT 'saved',
    cv_id           TEXT REFERENCES cvs(id) ON DELETE SET NULL,
    contact_name    TEXT,
    contact_email   TEXT,
    notes           TEXT,
    applied_at      TEXT,
    follow_up_at    TEXT,
    analysis_json   TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
  );
  CREATE INDEX applications_user ON applications(user_id, updated_at);
  CREATE TABLE profiles (
    user_id          TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data_json        TEXT NOT NULL,
    updated_at       TEXT NOT NULL
  );
  CREATE TABLE email_examples (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    language   TEXT NOT NULL,
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE emails (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    application_id TEXT REFERENCES applications(id) ON DELETE CASCADE,
    kind           TEXT NOT NULL,
    language       TEXT NOT NULL,
    subject        TEXT NOT NULL,
    body           TEXT NOT NULL,
    provider       TEXT NOT NULL,
    created_at     TEXT NOT NULL
  );
  CREATE INDEX emails_user ON emails(user_id, created_at);`,
  /* 5: files used by a CV when compiling (the photo) */ `
  CREATE TABLE cv_assets (
    cv_id      TEXT NOT NULL REFERENCES cvs(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    mime       TEXT NOT NULL,
    data       BLOB NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (cv_id, name)
  );`,
  /* 6: agenda — to-dos with reminders, and "did they answer?" checks */ `
  CREATE TABLE tasks (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    application_id TEXT REFERENCES applications(id) ON DELETE CASCADE,
    title          TEXT NOT NULL,
    kind           TEXT NOT NULL,
    due_at         TEXT NOT NULL,
    remind_before  INTEGER NOT NULL DEFAULT 60,
    note           TEXT,
    done_at        TEXT,
    notified_at    TEXT,
    created_at     TEXT NOT NULL
  );
  CREATE INDEX tasks_user ON tasks(user_id, due_at);
  CREATE TABLE application_checks (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    date           TEXT NOT NULL,
    result         TEXT NOT NULL,
    note           TEXT,
    created_at     TEXT NOT NULL
  );
  CREATE INDEX checks_user ON application_checks(user_id, date);`,
];

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  migrate(db);
  return db;
}

function migrate(db: Db) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export const now = () => new Date().toISOString();
