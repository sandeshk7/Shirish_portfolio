'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');

const COLLECTIONS = [
  'admins',
  'categories',
  'clients',
  'projects',
  'media',
  'services',
  'case_studies',
  'experience',
  'settings',
  'contact_messages'
];

const COLLECTION_SET = new Set(COLLECTIONS);
const writeQueues = new Map();
const instances = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });

function assertCollection(name) {
  if (!COLLECTION_SET.has(name)) {
    throw new Error(
      `Unknown collection "${name}". Expected one of: ${COLLECTIONS.join(', ')}`
    );
  }
}

function fileFor(name) {
  assertCollection(name);
  return path.join(DATA_DIR, `${name}.json`);
}

function timestamp() {
  return new Date().toISOString();
}

async function ensureFile(name) {
  const file = fileFor(name);
  try {
    await fsp.access(file, fs.constants.F_OK);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    try {
      await fsp.writeFile(file, '[]\n', { encoding: 'utf8', flag: 'wx' });
    } catch (writeErr) {
      if (writeErr.code !== 'EEXIST') throw writeErr;
    }
  }
}

async function readAll(name) {
  await ensureFile(name);
  const raw = await fsp.readFile(fileFor(name), 'utf8');
  if (!raw.trim()) return [];
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Failed to parse ${name}.json: ${err.message}`);
  }
  if (!Array.isArray(data)) {
    throw new Error(`${name}.json must contain a JSON array.`);
  }
  return data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function writeAll(name, records) {
  await ensureFile(name);
  const file = fileFor(name);

  try {
    const previous = await fsp.readFile(file, 'utf8');
    await fsp.writeFile(`${file}.bak`, previous, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  const json = `${JSON.stringify(records, null, 2)}\n`;
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, json, 'utf8');

  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await fsp.rename(temp, file);
      return;
    } catch (err) {
      lastError = err;
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) break;
      await sleep(20 * (attempt + 1));
    }
  }

  try {
    await fsp.unlink(temp);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  throw lastError;
}

function enqueue(name, task) {
  const previous = writeQueues.get(name) || Promise.resolve();
  const run = previous.then(task, task);
  writeQueues.set(
    name,
    run.then(
      () => undefined,
      () => undefined
    )
  );
  return run;
}

function nextId(records) {
  return records.reduce((max, record) => {
    const id = Number(record.id);
    return Number.isFinite(id) && id > max ? id : max;
  }, 0) + 1;
}

function matchesId(record, id) {
  return String(record.id) === String(id);
}

function createCollection(name) {
  assertCollection(name);

  return {
    name,

    async getAll() {
      return readAll(name);
    },

    async getById(id) {
      const records = await readAll(name);
      return records.find((record) => matchesId(record, id)) || null;
    },

    async find(filterFn) {
      if (typeof filterFn !== 'function') {
        throw new TypeError('find(filterFn) requires a function');
      }
      const records = await readAll(name);
      return records.filter(filterFn);
    },

    insert(data = {}) {
      return enqueue(name, async () => {
        const records = await readAll(name);
        const now = timestamp();
        const record = {
          ...data,
          id: nextId(records),
          created_at: now,
          updated_at: now
        };
        records.push(record);
        await writeAll(name, records);
        return record;
      });
    },

    update(id, patch = {}) {
      return enqueue(name, async () => {
        const records = await readAll(name);
        const index = records.findIndex((record) => matchesId(record, id));
        if (index === -1) return null;

        const current = records[index];
        const {
          id: _ignoredId,
          created_at: _ignoredCreatedAt,
          ...changes
        } = patch;

        const updated = {
          ...current,
          ...changes,
          id: current.id,
          created_at: current.created_at,
          updated_at: timestamp()
        };
        records[index] = updated;
        await writeAll(name, records);
        return updated;
      });
    },

    remove(id) {
      return enqueue(name, async () => {
        const records = await readAll(name);
        const index = records.findIndex((record) => matchesId(record, id));
        if (index === -1) return null;

        const [removed] = records.splice(index, 1);
        await writeAll(name, records);
        return removed;
      });
    },

    reorder(orderedIds = []) {
      return enqueue(name, async () => {
        if (!Array.isArray(orderedIds)) {
          throw new TypeError('reorder(orderedIds) requires an array');
        }
        const records = await readAll(name);
        orderedIds.forEach((id, position) => {
          const record = records.find((item) => matchesId(item, id));
          if (record) {
            record.sort_order = position;
            record.updated_at = timestamp();
          }
        });
        await writeAll(name, records);
        return records;
      });
    }
  };
}

function store(name) {
  assertCollection(name);
  if (!instances.has(name)) {
    instances.set(name, createCollection(name));
  }
  return instances.get(name);
}

store.collections = COLLECTIONS.slice();
store.dataDir = DATA_DIR;

for (const name of COLLECTIONS) {
  Object.defineProperty(store, name, {
    enumerable: true,
    get: () => store(name)
  });
}

module.exports = store;
