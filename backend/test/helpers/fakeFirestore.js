// A small in-memory stand-in for the parts of Firestore and firebase-admin
// the routes use: documents and subcollections, where/limit queries,
// batches, transactions, create(), recursiveDelete and server timestamps.
// Tests load a route with stubAdmin() so it talks to this instead of Google.

const Module = require('module');

class Timestamp {
  constructor(ms) { this.ms = ms; }
  static now() { return new Timestamp(Date.now()); }
  static fromMillis(ms) { return new Timestamp(ms); }
  toMillis() { return this.ms; }
}
const SERVER_TIME = Symbol('serverTimestamp');
const FieldValue = { serverTimestamp: () => SERVER_TIME };

const resolve = (data) => {
  const out = {};
  for (const [k, v] of Object.entries(data)) out[k] = v === SERVER_TIME ? Timestamp.now() : v;
  return out;
};

function createDb(seed = {}) {
  // Every document lives here by its full path: 'weddingApps/w1/members/u1'.
  const docs = new Map(Object.entries(seed).map(([p, d]) => [p, { ...d }]));

  const snap = (ref) => ({
    id: ref.id, ref, exists: docs.has(ref.path),
    data: () => (docs.has(ref.path) ? { ...docs.get(ref.path) } : undefined),
  });
  const write = {
    set: (ref, data, opts) => {
      const base = opts && opts.merge && docs.has(ref.path) ? docs.get(ref.path) : {};
      docs.set(ref.path, { ...base, ...resolve(data) });
    },
    update: (ref, data) => {
      if (!docs.has(ref.path)) { const e = new Error(`No document to update: ${ref.path}`); e.code = 5; throw e; }
      docs.set(ref.path, { ...docs.get(ref.path), ...resolve(data) });
    },
    delete: (ref) => { docs.delete(ref.path); },
  };

  function docRef(path) {
    const id = path.split('/').pop();
    return {
      id, path,
      get: async () => snap(docRef(path)),
      set: async (data, opts) => write.set(docRef(path), data, opts),
      update: async (data) => write.update(docRef(path), data),
      delete: async () => write.delete(docRef(path)),
      create: async (data) => {
        if (docs.has(path)) { const e = new Error('Already exists'); e.code = 6; throw e; }
        write.set(docRef(path), data);
      },
      collection: (name) => colRef(`${path}/${name}`),
    };
  }
  let autoId = 0;
  function query(path, filters, max) {
    const run = () => {
      const depth = path.split('/').length + 1;
      let found = [...docs.keys()]
        .filter((p) => p.startsWith(`${path}/`) && p.split('/').length === depth)
        .map((p) => docRef(p))
        .filter((r) => filters.every(([f, op, v]) => {
          const val = docs.get(r.path)[f];
          if (op === '==') return val === v;
          if (op === 'in') return v.includes(val);
          if (op === 'array-contains') return Array.isArray(val) && val.includes(v);
          throw new Error(`fakeFirestore: unsupported operator ${op}`);
        }));
      if (max != null) found = found.slice(0, max);
      const list = found.map(snap);
      return { docs: list, empty: list.length === 0, size: list.length };
    };
    return {
      where: (f, op, v) => query(path, [...filters, [f, op, v]], max),
      limit: (n) => query(path, filters, n),
      get: async () => run(),
    };
  }
  function colRef(path) {
    return {
      id: path.split('/').pop(), path,
      doc: (id) => docRef(`${path}/${id || `auto${++autoId}`}`),
      ...query(path, [], null),
    };
  }

  const db = {
    docs,
    collection: (name) => colRef(name),
    batch: () => {
      const ops = [];
      return {
        set: (ref, d, o) => { ops.push(() => write.set(ref, d, o)); },
        update: (ref, d) => { ops.push(() => write.update(ref, d)); },
        delete: (ref) => { ops.push(() => write.delete(ref)); },
        commit: async () => { ops.forEach((op) => op()); },
      };
    },
    runTransaction: async (fn) => {
      const ops = [];
      const tx = {
        get: async (ref) => snap(ref),
        set: (ref, d, o) => { ops.push(() => write.set(ref, d, o)); },
        update: (ref, d) => { ops.push(() => write.update(ref, d)); },
        delete: (ref) => { ops.push(() => write.delete(ref)); },
      };
      const result = await fn(tx);
      ops.forEach((op) => op());
      return result;
    },
    recursiveDelete: async (ref) => {
      for (const p of [...docs.keys()]) if (p === ref.path || p.startsWith(`${ref.path}/`)) docs.delete(p);
    },
  };
  return db;
}

// Tokens are 'token-<uid>'; users holds what auth().getUser returns.
function fakeAdmin({ users = {}, messaging = null } = {}) {
  return {
    messaging: () => messaging,
    auth: () => ({
      verifyIdToken: async (t) => {
        const m = /^token-(.+)$/.exec(t || '');
        if (!m) throw new Error('bad token');
        return { uid: m[1], email: (users[m[1]] && users[m[1]].email) || `${m[1]}@example.com`, name: users[m[1]] && users[m[1]].displayName };
      },
      getUser: async (uid) => {
        if (!users[uid]) throw new Error('no such user');
        return { uid, ...users[uid] };
      },
    }),
    firestore: { FieldValue, Timestamp },
  };
}

// Loads a module with firebase-admin and the app's firebase/firebase.js
// replaced by the fakes. Everything else loads as normal.
function loadWithFakes(modulePath, { db, admin }) {
  const orig = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'firebase-admin') return admin;
    if (/firebase\/firebase$/.test(request)) return db;
    return orig.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve(modulePath)];
    return require(modulePath);
  } finally {
    Module._load = orig;
  }
}

// Serves an express router on a free port. Returns { call, close }.
async function serve(path, router) {
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use(path, router);
  const server = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
  const port = server.address().port;
  // Plain http with no connection pool: a pooled socket left over from a
  // closed test server can land on a reused port and fail at random.
  const http = require('http');
  const call = (method, url, { uid, body } = {}) => new Promise((ok, fail) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({
      host: '127.0.0.1', port, path: path + url, method, agent: false,
      headers: { 'content-type': 'application/json', ...(uid ? { authorization: `Bearer token-${uid}` } : {}),
        ...(data ? { 'content-length': Buffer.byteLength(data) } : {}) },
    }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        let json;
        try { json = JSON.parse(text); } catch { json = text; }
        ok({ status: res.statusCode, body: json });
      });
    });
    req.on('error', fail);
    if (data) req.write(data);
    req.end();
  });
  return { call, close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}

module.exports = { createDb, fakeAdmin, loadWithFakes, serve, Timestamp, FieldValue };
