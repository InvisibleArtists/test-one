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

function poolFor(url, max) {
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
    max
  });
  // A connection the database drops while idle is logged; the pool opens a new one.
  pool.on('error', (e) => console.error('Database connection dropped:', e.message));
  return pool;
}

async function ensureTables(db) {
  await db.query('CREATE TABLE IF NOT EXISTS quizmass_kv (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
  await db.query('CREATE TABLE IF NOT EXISTS quizmass_blob (id text PRIMARY KEY, owner text NOT NULL, type text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
}

// Moving to a new database: copies everything from the old one, but only
// while the new one is still empty, so it happens once and never again
// (and never touches the old one after that, even once it has expired).
// All in one transaction: a failed copy leaves the new database empty, and
// the start-up fails so the version already running stays up.
async function copyIfEmpty(toUrl, fromUrl, log) {
  const to = poolFor(toUrl, 1);
  try {
    await ensureTables(to);
    const has = await to.query('SELECT (SELECT count(*) FROM quizmass_kv) + (SELECT count(*) FROM quizmass_blob) AS n');
    if (Number(has.rows[0].n) > 0) return false;
    const from = poolFor(fromUrl, 1);
    const client = await to.connect();
    try {
      const kv = await from.query('SELECT key, value, updated_at FROM quizmass_kv');
      const ids = await from.query('SELECT id FROM quizmass_blob');
      await client.query('BEGIN');
      for (const row of kv.rows) {
        await client.query('INSERT INTO quizmass_kv (key, value, updated_at) VALUES ($1, $2, $3)', [row.key, JSON.stringify(row.value), row.updated_at]);
      }
      for (const { id } of ids.rows) {
        const b = (await from.query('SELECT id, owner, type, data, created_at FROM quizmass_blob WHERE id = $1', [id])).rows[0];
        if (b) await client.query('INSERT INTO quizmass_blob (id, owner, type, data, created_at) VALUES ($1, $2, $3, $4, $5)', [b.id, b.owner, b.type, b.data, b.created_at]);
      }
      await client.query('COMMIT');
      log(`Copied ${kv.rows.length} records and ${ids.rows.length} photos/videos to the new database.`);
      return true;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
      await from.end();
    }
  } finally {
    await to.end();
  }
}

function postgresStore(url, beforeOpen) {
  const pool = poolFor(url, 3);
  const queue = {};
  let data = {};
  return {
    kind: 'postgres',
    async open() {
      if (beforeOpen) await beforeOpen();
      await ensureTables(pool);
      const rows = await pool.query('SELECT key, value FROM quizmass_kv');
      data = {};
      for (const row of rows.rows) data[row.key] = row.value;
    },
    get(key) { return data[key] === undefined ? null : JSON.parse(JSON.stringify(data[key])); },
    async set(key, value) {
      data[key] = value;
      // Writes to one key go in the order they were made, so an older value can
      // never land after a newer one when two saves overlap.
      const json = JSON.stringify(value);
      const run = (queue[key] || Promise.resolve()).catch(() => {}).then(() => pool.query(
        'INSERT INTO quizmass_kv (key, value, updated_at) VALUES ($1, $2, now()) ' +
        'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()',
        [key, json]
      ));
      queue[key] = run;
      try { await run; } finally { if (queue[key] === run) delete queue[key]; }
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

// QUIZMASS_DATABASE_URL, when set, is the database to use, and DATABASE_URL
// (Render's own, linked by render.yaml) is only read once, to copy from.
function makeStore(log = console.log) {
  const chosen = process.env.QUIZMASS_DATABASE_URL;
  const render = process.env.DATABASE_URL;
  if (chosen) {
    const moving = render && render !== chosen;
    return postgresStore(chosen, moving ? () => copyIfEmpty(chosen, render, log) : null);
  }
  if (render) return postgresStore(render);
  const file = process.env.QUIZMASS_DATA || path.join(__dirname, 'data', 'quizmass-data.json');
  return fileStore(file);
}

module.exports = { makeStore };
