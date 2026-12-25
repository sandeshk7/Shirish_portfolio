'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-store-'));
process.env.DATA_DIR = tempDir;

const store = require('./store');

async function run() {
  const projects = store.projects;

  assert.deepStrictEqual(await projects.getAll(), [], 'collection starts empty');

  const first = await projects.insert({ title: 'Alpha', slug: 'alpha' });
  const second = await projects.insert({ title: 'Beta', slug: 'beta' });
  assert.strictEqual(first.id, 1, 'first id is 1');
  assert.strictEqual(second.id, 2, 'second id is 2');
  assert.ok(first.created_at && first.updated_at, 'timestamps are set');

  const updated = await projects.update(first.id, { title: 'Alpha Updated' });
  assert.strictEqual(updated.title, 'Alpha Updated', 'record is updated');

  await projects.reorder([second.id, first.id]);
  const reordered = await projects.getAll();
  assert.strictEqual(
    reordered.find((record) => record.id === second.id).sort_order,
    0
  );
  assert.strictEqual(
    reordered.find((record) => record.id === first.id).sort_order,
    1
  );

  const removed = await projects.remove(second.id);
  assert.strictEqual(removed.id, second.id, 'record is removed');
  assert.strictEqual((await projects.getAll()).length, 1);

  const file = path.join(tempDir, 'projects.json');
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(Array.isArray(parsed), 'file contains a JSON array');
  assert.strictEqual(parsed.length, 1, 'file has the expected record count');
  assert.ok(fs.existsSync(`${file}.bak`), 'backup file exists');

  console.log('store test passed: insert, update, reorder, remove, valid JSON');
}

run()
  .then(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.exit(0);
  })
  .catch((err) => {
    console.error('store test failed:', err);
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.exit(1);
  });
