'use strict';

// Where Quizmass keeps what must outlive a restart: the five people and
// their sign-in links, everyone's own quiz rounds, and the Secret Santa draw.
//
// Online (Render) it is a Postgres database named by DATABASE_URL. On a
// laptop, or in the tests, it is one JSON file. Either way the rest of the
// app sees the same thing: a small key-value store, read once into memory
// at start-up and written through on every change.

const fs = require('fs');
const path = require('path');

function fileStore(file) {
  let data = {};
  return {
    kind: 'file',
    async open() {
      try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { data = {}; }
    },
    get(key) { return data[key] === undefined ? null : JSON.parse(JSON.stringify(data[key])); },
    async set(key, value) {
      data[key] = value;
      const temp = file + '.tmp';
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n');
      fs.renameSync(temp, file);
    },
    async close() {}
  };
}

function postgresStore(url) {
  const { Pool } = require('pg');
  let host = '';
  try { host = new URL(url).hostname; } catch (e) {}
  // A database on this machine, or Render's internal address (a bare name
  // such as dpg-abc123-a), needs no TLS. A public address (one with dots,
  // such as Render's external URL or Neon) does.
  const plain = !host || host === 'localhost' || host === '127.0.0.1' || !host.includes('.');
  const pool = new Pool({
    connectionString: url,
    ssl: plain || process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    max: 3
  });
  let data = {};
  return {
    kind: 'postgres',
    async open() {
      await pool.query('CREATE TABLE IF NOT EXISTS quizmass_kv (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
      const rows = await pool.query('SELECT key, value FROM quizmass_kv');
      data = {};
      for (const row of rows.rows) data[row.key] = row.value;
    },
    get(key) { return data[key] === undefined ? null : JSON.parse(JSON.stringify(data[key])); },
    async set(key, value) {
      data[key] = value;
      await pool.query(
        'INSERT INTO quizmass_kv (key, value, updated_at) VALUES ($1, $2, now()) ' +
        'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()',
        [key, JSON.stringify(value)]
      );
    },
    async close() { await pool.end(); }
  };
}

function makeStore() {
  if (process.env.DATABASE_URL) return postgresStore(process.env.DATABASE_URL);
  const file = process.env.QUIZMASS_DATA || path.join(__dirname, 'data', 'quizmass-data.json');
  return fileStore(file);
}

module.exports = { makeStore };
