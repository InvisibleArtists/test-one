'use strict';

// Where Quizzmass keeps what must outlive a restart: the people and
// their sign-in links, everyone's own quiz rounds, and the Secret Santa draw.
//
// Online (Render) it is a Postgres database named by DATABASE_URL. On a
// laptop, or in the tests, it is one JSON file. Either way the rest of the
// app sees the same thing: a small key-value store, read once into memory
// at start-up and written through on every change.
//
// Photos for the photo rounds, and videos of your own, are kept apart from that, as "blobs": they are
// big, and only ever fetched one at a time, so they are not held in memory.

const fs = require('fs');
const path = require('path');

function fileStore(file) {
  let data = {};
  const blobDir = file.replace(/\.json$/, '') + '-photos';
  const blobFiles = () => {
    let names = [];
    try { names = fs.readdirSync(blobDir); } catch (e) {}
    return names.map((n) => {
      const m = /^([a-z0-9-]+)__([a-f0-9]+)\.(jpg|png|webp|mp4|mov|webm)$/.exec(n);
      return m ? { owner: m[1], id: m[2], type: TYPE[m[3]], full: path.join(blobDir, n) } : null;
    }).filter(Boolean);
  };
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
    async putBlob(id, owner, type, buffer) {
      fs.mkdirSync(blobDir, { recursive: true });
      fs.writeFileSync(path.join(blobDir, owner + '__' + id + '.' + EXT[type]), buffer);
    },
    async getBlob(id) {
      const name = blobFiles().find((f) => f.id === id);
      if (!name) return null;
      return { owner: name.owner, type: name.type, data: fs.readFileSync(name.full), created: fs.statSync(name.full).mtimeMs };
    },
    async listBlobs(owner) {
      return blobFiles().filter((f) => f.owner === owner)
        .map((f) => ({ id: f.id, type: f.type, created: fs.statSync(f.full).mtimeMs }));
    },
    async deleteBlob(id) {
      const name = blobFiles().find((f) => f.id === id);
      if (name) fs.unlinkSync(name.full);
    },
    async close() {}
  };
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
const TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };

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
      await pool.query('CREATE TABLE IF NOT EXISTS quizmass_blob (id text PRIMARY KEY, owner text NOT NULL, type text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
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
    async putBlob(id, owner, type, buffer) {
      await pool.query('INSERT INTO quizmass_blob (id, owner, type, data) VALUES ($1, $2, $3, $4)', [id, owner, type, buffer]);
    },
    async getBlob(id) {
      const r = await pool.query('SELECT owner, type, data, created_at FROM quizmass_blob WHERE id = $1', [id]);
      if (!r.rows.length) return null;
      const row = r.rows[0];
      return { owner: row.owner, type: row.type, data: row.data, created: new Date(row.created_at).getTime() };
    },
    async listBlobs(owner) {
      const r = await pool.query('SELECT id, type, created_at FROM quizmass_blob WHERE owner = $1', [owner]);
      return r.rows.map((row) => ({ id: row.id, type: row.type, created: new Date(row.created_at).getTime() }));
    },
    async deleteBlob(id) { await pool.query('DELETE FROM quizmass_blob WHERE id = $1', [id]); },
    async close() { await pool.end(); }
  };
}

function makeStore() {
  if (process.env.DATABASE_URL) return postgresStore(process.env.DATABASE_URL);
  const file = process.env.QUIZMASS_DATA || path.join(__dirname, 'data', 'quizmass-data.json');
  return fileStore(file);
}

module.exports = { makeStore };
