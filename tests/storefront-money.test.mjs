import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_MONEY_LOCALE, formatPrice } from "../app/lib/money.ts";

const require = createRequire(import.meta.url);
const {
  prepareStorefrontPrices,
} = require("../scripts/prepare-storefront-prices.cjs");
const visible = (value) => value.replace(/[\u00a0\u202f]/g, " ");

test("South African prices use rands, grouped thousands and decimal commas", () => {
  assert.equal(DEFAULT_MONEY_LOCALE, "en-ZA");
  assert.equal(
    visible(formatPrice({ amount: "1899.00", currencyCode: "ZAR" })),
    "R 1 899,00",
  );
  assert.equal(
    visible(formatPrice({ amount: "2500.50", currencyCode: "ZAR" })),
    "R 2 500,50",
  );
});

test("zero and fractional prices retain their cent values", () => {
  assert.equal(
    visible(formatPrice({ amount: "0.00", currencyCode: "ZAR" })),
    "R 0,00",
  );
  assert.equal(
    visible(formatPrice({ amount: "15.95", currencyCode: "ZAR" })),
    "R 15,95",
  );
});

test("the formatter keeps a foreign currency instead of relabelling it as rands", () => {
  const input = { amount: "1200.10", currencyCode: "USD" };
  assert.equal(visible(formatPrice(input)), "US$1 200,10");
  assert.deepEqual(input, { amount: "1200.10", currencyCode: "USD" });
});

test("callers can still pass an explicit locale", () => {
  assert.equal(
    visible(formatPrice({ amount: "1899.00", currencyCode: "ZAR" }, "en-US")),
    "ZAR 1,899.00",
  );
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "storefront-prices-"));
  mkdirSync(join(root, "app/lib"), { recursive: true });
  mkdirSync(join(root, "tests"));
  const pkg = {
    name: "generated-storefront",
    type: "module",
    dependencies: {
      "@shopify/hydrogen": "2026.10.2",
      "react-router": "7.15.1",
    },
    devDependencies: { typescript: "5.9.3" },
    scripts: {
      dev: "vite dev",
      build: "react-router build",
      typecheck:
        "react-router typegen && tsc && hydrogen gql check --fail-on-warn",
      "test:setup": "node --test tests/storefront-setup.test.cjs",
    },
  };
  writeFileSync(
    join(root, "package.json"),
    `${JSON.stringify(pkg, null, 2)}\n`,
  );
  writeFileSync(join(root, "package-lock.json"), "retain-generated-lockfile\n");
  writeFileSync(
    join(root, "tests/storefront-money.test.mjs"),
    "retain-tests\n",
  );
  writeFileSync(
    join(root, "app/lib/money.ts"),
    'import { formatMoney } from "@shopify/hydrogen";\nexport const DEFAULT_MONEY_LOCALE = "en-US";\nexport const retainedMoneyHelper = true;\n',
  );
  writeFileSync(
    join(root, "app/lib/shop.ts"),
    'export const storefrontConfig = { storeDomain: "retain-existing-domain", i18n: { country: "US", language: "EN" } } as const;\nexport const retainedShopHelper = true;\n',
  );
  return { root, pkg };
}

test("price preparation preserves the generated helpers, source settings and dependencies", () => {
  const { root, pkg } = fixture();
  try {
    const beforeMoney = readFileSync(join(root, "app/lib/money.ts"), "utf8");
    const beforeShop = readFileSync(join(root, "app/lib/shop.ts"), "utf8");
    assert.equal(prepareStorefrontPrices(root).changed.length, 3);
    assert.equal(
      readFileSync(join(root, "app/lib/money.ts"), "utf8"),
      beforeMoney.replace('"en-US"', '"en-ZA"'),
    );
    assert.equal(
      readFileSync(join(root, "app/lib/shop.ts"), "utf8"),
      beforeShop.replace('"US"', '"ZA"'),
    );
    assert.equal(
      readFileSync(join(root, "package-lock.json"), "utf8"),
      "retain-generated-lockfile\n",
    );
    const next = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    assert.deepEqual(next.dependencies, pkg.dependencies);
    assert.deepEqual(next.devDependencies, pkg.devDependencies);
    assert.equal(next.scripts.typecheck, pkg.scripts.typecheck);
    assert.equal(next.scripts.test, "npm run test:storefront");
    assert.deepEqual(prepareStorefrontPrices(root).changed, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an unfamiliar template setting stops preparation before source changes", () => {
  const { root } = fixture();
  try {
    const money = readFileSync(join(root, "app/lib/money.ts"), "utf8");
    writeFileSync(
      join(root, "app/lib/shop.ts"),
      'export const storefrontConfig = { i18n: { country: "GB", language: "EN" } };\n',
    );
    assert.throws(
      () => prepareStorefrontPrices(root),
      /default storefront country/,
    );
    assert.equal(readFileSync(join(root, "app/lib/money.ts"), "utf8"), money);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("custom commands and an existing test runner are retained", () => {
  const { root, pkg } = fixture();
  try {
    pkg.scripts.test = "retain-custom-tests";
    writeFileSync(join(root, "package.json"), JSON.stringify(pkg));
    prepareStorefrontPrices(root);
    assert.equal(
      JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.test,
      "retain-custom-tests",
    );
    const money = readFileSync(join(root, "app/lib/money.ts"), "utf8");
    const next = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    next.scripts["test:money"] = "retain-custom-money-command";
    writeFileSync(join(root, "package.json"), JSON.stringify(next));
    assert.throws(() => prepareStorefrontPrices(root), /customized/);
    assert.equal(readFileSync(join(root, "app/lib/money.ts"), "utf8"), money);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
