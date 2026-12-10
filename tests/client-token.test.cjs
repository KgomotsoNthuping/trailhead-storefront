const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.resolve(__dirname, '../scripts/check-client-token.cjs');
const token = 'synthetic-private-token-for-test-only';
const key = 'PRIVATE_STOREFRONT_API_TOKEN';

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'client-token-'));
  const env = { ...process.env };
  delete env[key];
  const write = (name, content) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const check = (extra = {}) => spawnSync(process.execPath, [script], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
  try { run(write, check, root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('clean nested client files pass and server token is ignored', () => fixture((write, check) => {
  write('.env', `${key}="${token}"\n`);
  write('dist/client/assets/main.js', 'safe');
  write('dist/server/index.js', token);
  const result = check();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /PASS.*1 client file/);
  assert.ok(!result.stdout.includes(token));
}));
test('token leak in a nested source map fails without printing the token', () => fixture((write, check) => {
  write('dist/client/assets/main.js.map', token);
  const result = check({ [key]: token });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /found in 1 client file/);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(token));
}));
test('absent token fails closed', () => fixture((write, check) => {
  write('dist/client/main.js', 'safe');
  assert.match(check().stderr, /No private Storefront token/);
  assert.equal(check().status, 1);
}));
test('absent client build fails closed', () => fixture((write, check) => {
  const result = check({ [key]: token });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /dist\/client is missing/);
}));
test('empty client build fails closed', () => fixture((write, check, root) => {
  fs.mkdirSync(path.join(root, 'dist/client'), { recursive: true });
  const result = check({ [key]: token });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /contains no files/);
}));
test('production local environment token is also scanned', () => fixture((write, check) => {
  write('.env.production.local', `${key}=${token}`);
  write('dist/client/main.js', token);
  assert.equal(check({ [key]: 'another-synthetic-token' }).status, 1);
}));
