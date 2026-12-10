const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const taskProcess = require("node:process");
const test = require("node:test");
const { prepareStorefront } = require("../scripts/prepare-storefront.cjs");
const {
  inspectStorefrontEnvironment,
  readStorefrontEnvironment,
} = require("../scripts/check-storefront-env.cjs");

function temporary() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "trailhead-storefront-"));
}

function fixture() {
  const root = temporary();
  const pkg = {
    name: "generated-storefront",
    type: "module",
    scripts: {
      dev: "vite dev",
      build: "react-router build",
      typecheck:
        "react-router typegen && tsc && hydrogen gql check --fail-on-warn",
      test: "retain-existing-tests",
    },
    dependencies: {
      "@shopify/hydrogen": "2026.10.4",
      "react-router": "7.15.1",
    },
    devDependencies: { typescript: "5.9.3" },
    engines: { node: "^22.12 || ^24" },
    packageManager: "npm@11.17.0",
  };
  fs.mkdirSync(path.join(root, "app"));
  fs.mkdirSync(path.join(root, "scripts"));
  fs.mkdirSync(path.join(root, "tests"));
  fs.writeFileSync(
    path.join(root, "package.json"),
    `${JSON.stringify(pkg, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(root, ".gitignore"),
    "node_modules\r\ncustom-cache/\r\n",
  );
  fs.writeFileSync(
    path.join(root, "package-lock.json"),
    "retained generated lockfile\n",
  );
  for (const file of [
    "server.ts",
    "app/root.tsx",
    "scripts/check-storefront-env.cjs",
    "tests/storefront-setup.test.cjs",
  ])
    fs.writeFileSync(path.join(root, file), "retained generated content\n");
  return { root, pkg };
}

test("preparation adds checks while retaining generated scripts, dependencies and runtime source", () => {
  const { root, pkg } = fixture();
  try {
    const untouched = ["package-lock.json", "server.ts", "app/root.tsx"].map(
      (file) => fs.readFileSync(path.join(root, file), "utf8"),
    );
    assert.deepEqual(prepareStorefront(root), {
      packageChanged: true,
      ignoreChanged: true,
    });
    const next = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    );
    assert.deepEqual(next, {
      ...pkg,
      scripts: {
        ...pkg.scripts,
        "check:store": "node scripts/check-storefront-env.cjs",
        "test:setup": "node --test tests/storefront-setup.test.cjs",
      },
    });
    assert.deepEqual(
      ["package-lock.json", "server.ts", "app/root.tsx"].map((file) =>
        fs.readFileSync(path.join(root, file), "utf8"),
      ),
      untouched,
    );
    assert.ok(
      fs
        .readFileSync(path.join(root, ".gitignore"), "utf8")
        .startsWith("node_modules\r\ncustom-cache/\r\n"),
    );
    assert.deepEqual(prepareStorefront(root), {
      packageChanged: false,
      ignoreChanged: false,
    });
    assert.equal(fs.existsSync(path.join(root, "docs")), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an embedded app or older Hydrogen project is rejected before any package changes", () => {
  const { root, pkg } = fixture();
  try {
    for (const dependencies of [
      { "@shopify/shopify-app-react-router": "3.0.0" },
      { "@shopify/hydrogen": "2026.4.7", "react-router": "7.15.1" },
    ]) {
      const original = JSON.stringify({ ...pkg, dependencies });
      fs.writeFileSync(path.join(root, "package.json"), original);
      assert.throws(
        () => prepareStorefront(root),
        /Hydrogen 2026-10 React Router/,
      );
      assert.equal(
        fs.readFileSync(path.join(root, "package.json"), "utf8"),
        original,
      );
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a customized check command is preserved and reported", () => {
  const { root, pkg } = fixture();
  try {
    pkg.scripts["check:store"] = "retain-custom-command";
    const original = JSON.stringify(pkg);
    fs.writeFileSync(path.join(root, "package.json"), original);
    assert.throws(() => prepareStorefront(root), /customized/);
    assert.equal(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
      original,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an incomplete download is rejected before setup files are rewritten", () => {
  const { root } = fixture();
  try {
    const before = fs.readFileSync(path.join(root, "package.json"), "utf8");
    fs.unlinkSync(path.join(root, "tests/storefront-setup.test.cjs"));
    assert.throws(() => prepareStorefront(root), /incomplete/);
    assert.equal(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
      before,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the environment check accepts configured store variables without exposing their values", () => {
  const result = inspectStorefrontEnvironment({
    PUBLIC_STORE_DOMAIN: "training.myshopify.com",
    PRIVATE_STOREFRONT_API_TOKEN: "local-test-token",
    PUBLIC_STOREFRONT_ID: "local-test-id",
  });
  assert.deepEqual(result, { configured: true, analyticsIdPresent: true });
  assert.equal(JSON.stringify(result).includes("local-test-token"), false);
});

for (const domain of ["mock.shop", "camping.mock.shop", "https://mock.shop/"]) {
  test(`demo data is rejected for ${domain}`, () => {
    assert.throws(
      () =>
        inspectStorefrontEnvironment({
          PUBLIC_STORE_DOMAIN: domain,
          PRIVATE_STOREFRONT_API_TOKEN: "local-test-token",
        }),
      /demo data/,
    );
  });
}

test("a missing token or domain cannot pass as a connected catalog", () => {
  for (const values of [
    {},
    { PUBLIC_STORE_DOMAIN: "training.myshopify.com" },
    {
      PUBLIC_STORE_DOMAIN: "training.myshopify.com",
      PRIVATE_STOREFRONT_API_TOKEN: " ",
    },
  ])
    assert.throws(() => inspectStorefrontEnvironment(values));
});

test("malformed host configuration is rejected without echoing its contents", () => {
  for (const domain of [
    "http://training.myshopify.com",
    "https://user:private-sentinel@training.myshopify.com",
    "https://training.myshopify.com/admin",
    "127.0.0.1",
    "localhost",
    "https://training.myshopify.com?token=private-sentinel",
  ])
    assert.throws(
      () =>
        inspectStorefrontEnvironment({
          PUBLIC_STORE_DOMAIN: domain,
          PRIVATE_STOREFRONT_API_TOKEN: "local-test-token",
        }),
      (error) => !error.message.includes("private-sentinel"),
    );
});

test("local development env priority and process overrides match the configured sources", () => {
  const root = temporary();
  try {
    fs.writeFileSync(
      path.join(root, ".env"),
      'PUBLIC_STORE_DOMAIN=training.myshopify.com\r\nPRIVATE_STOREFRONT_API_TOKEN="base-token"\r\n',
    );
    fs.writeFileSync(
      path.join(root, ".env.local"),
      'PRIVATE_STOREFRONT_API_TOKEN="local-token"\n',
    );
    fs.writeFileSync(
      path.join(root, ".env.development"),
      'PRIVATE_STOREFRONT_API_TOKEN="development-token"\n',
    );
    fs.writeFileSync(
      path.join(root, ".env.development.local"),
      'PRIVATE_STOREFRONT_API_TOKEN="development-local-token"\n',
    );
    assert.equal(
      readStorefrontEnvironment(root, {}).PRIVATE_STOREFRONT_API_TOKEN,
      "development-local-token",
    );
    assert.equal(
      readStorefrontEnvironment(root, {
        PRIVATE_STOREFRONT_API_TOKEN: "process-token",
      }).PRIVATE_STOREFRONT_API_TOKEN,
      "process-token",
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("CLI success and failure output never contains the private token", () => {
  const root = temporary();
  const script = path.resolve(__dirname, "../scripts/check-storefront-env.cjs");
  const secret = "private-token-output-sentinel";
  try {
    for (const domain of ["training.myshopify.com", "mock.shop"]) {
      const env = {
        ...taskProcess.env,
        PUBLIC_STORE_DOMAIN: domain,
        PRIVATE_STOREFRONT_API_TOKEN: secret,
      };
      const run = spawnSync(taskProcess.execPath, [script], {
        cwd: root,
        env,
        encoding: "utf8",
      });
      assert.equal(run.status, domain === "mock.shop" ? 1 : 0);
      assert.equal(`${run.stdout}${run.stderr}`.includes(secret), false);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("forced mock mode cannot pass with a real-store hostname and token", () => {
  assert.throws(
    () =>
      inspectStorefrontEnvironment({
        PUBLIC_STORE_DOMAIN: "training.myshopify.com",
        PRIVATE_STOREFRONT_API_TOKEN: "local-test-token",
        MOCK_SHOP: "1",
      }),
    /forces demo data/,
  );
  assert.equal(
    inspectStorefrontEnvironment({
      PUBLIC_STORE_DOMAIN: "training.myshopify.com",
      PRIVATE_STOREFRONT_API_TOKEN: "local-test-token",
      MOCK_SHOP: "0",
    }).configured,
    true,
  );
});

test("forced mock mode is read from env files and current-process overrides", () => {
  const root = temporary();
  try {
    fs.writeFileSync(
      path.join(root, ".env"),
      "PUBLIC_STORE_DOMAIN=training.myshopify.com\nPRIVATE_STOREFRONT_API_TOKEN=local-test-token\nMOCK_SHOP=1\n",
    );
    assert.throws(
      () => inspectStorefrontEnvironment(readStorefrontEnvironment(root, {})),
      /forces demo data/,
    );
    assert.equal(
      inspectStorefrontEnvironment(
        readStorefrontEnvironment(root, { MOCK_SHOP: "0" }),
      ).configured,
      true,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
