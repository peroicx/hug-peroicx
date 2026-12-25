
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const config = require("./config");

// Создаём папку базы данных, если её ещё нет
const databaseDirectory = path.dirname(config.databasePath);

fs.mkdirSync(databaseDirectory, { recursive: true });

// Подключаем SQLite
const db = new Database(config.databasePath);

// Настройки SQLite
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

// Создаём таблицы
db.exec(`
    CREATE TABLE IF NOT EXISTS invitations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_hash TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER,
        accepted_by TEXT
    );

    CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        recipient_id TEXT NOT NULL,
        type TEXT NOT NULL,
        payload TEXT,
        created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hug_sessions (
        id TEXT PRIMARY KEY,
        initiator_id TEXT NOT NULL,
        partner_id TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE INDEX IF NOT EXISTS idx_events_recipient_created
    ON events(recipient_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_invitations_expires_at
    ON invitations(expires_at);
`);

module.exports = db;
