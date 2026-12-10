const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");

const script = path.resolve(__dirname, "../scripts/check-client-boundary.cjs");
const sentinel = "synthetic-sensitive-content-not-for-output";

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "client-boundary-"));
  const write = (name, content) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const check = () => spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8" });
  try {
    run({ root, write, check });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("clean nested client assets pass without store credentials", () => fixture(({ write, check }) => {
  write("dist/client/assets/app.js", 'const store = "PUBLIC_STORE_DOMAIN";');
  write("dist/client/images/example.png", Buffer.from([0, 1, 2, 3]));
  const result = check();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /PASS.*2 client file/);
}));

test("a private Storefront identifier in a nested bundle fails without exposing content", () => fixture(({ write, check }) => {
  write("dist/client/assets/chunks/app.js", `const PRIVATE_STOREFRONT_API_TOKEN = "${sentinel}";`);
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /found in 1 client file/);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(sentinel));
}));

test("source maps are included in the private-identifier check", () => fixture(({ write, check }) => {
  write("dist/client/assets/app.js.map", JSON.stringify({ sourcesContent: ["PRIVATE_STOREFRONT"] }));
  assert.equal(check().status, 1);
}));

test("session secret identifiers also fail without printing their values", () => fixture(({ write, check }) => {
  write("dist/client/assets/app.js", `const SESSION_SECRET = "${sentinel}";`);
  const result = check();
  assert.equal(result.status, 1);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(sentinel));
}));

test("server bundles are outside the browser scan", () => fixture(({ write, check }) => {
  write("dist/client/app.js", 'const title = "Trailhead Gear";');
  write("dist/server/index.js", "PRIVATE_STOREFRONT_API_TOKEN SESSION_SECRET");
  assert.equal(check().status, 0);
}));

test("a missing browser build cannot pass", () => fixture(({ check }) => {
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Could not safely scan/);
}));

test("an empty browser build cannot pass", () => fixture(({ root, check }) => {
  fs.mkdirSync(path.join(root, "dist/client"), { recursive: true });
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /contains no files/);
}));

test("a linked directory cannot make the scanner read outside the client build", () => fixture(({ root, write, check }) => {
  write("outside/config.js", sentinel);
  write("dist/client/app.js", "safe");
  fs.symlinkSync(path.join(root, "outside"), path.join(root, "dist/client/linked"), "junction");
  const result = check();
  assert.equal(result.status, 1);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(sentinel));
}));
