import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildClientSchema, parse, validate } from "graphql";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = mkdtempSync(`${root}.account-savings-test-`);
async function compile(path, name) {
  const source = readFileSync(new URL(`../app/${path}`, import.meta.url), "utf8")
    .replace(/"~\/([^"\n]+)"/g, (_match, target) => JSON.stringify(new URL(`../app/${target}.ts`, import.meta.url).href));
  const target = `${temporary}/${name}.mjs`;
  writeFileSync(target, ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText);
  return import(pathToFileURL(target).href);
}
let OrderSavings;
let createRequestCustomerAccount;
try {
  ({ OrderSavings } = await compile("components/OrderSavings.tsx", "OrderSavings"));
  ({ createRequestCustomerAccount } = await compile("lib/customer-account.ts", "customer-account"));
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

const accountSource = readFileSync(new URL("../app/routes/account.tsx", import.meta.url), "utf8");
const query = accountSource.match(/gql\(`([\s\S]*?)`\)/)?.[1];
assert.ok(query, "Account query must be available for schema validation");
const schemaData = JSON.parse(readFileSync(new URL("../node_modules/@shopify/hydrogen/dist/customer-account.schema.json", import.meta.url), "utf8"));
const schema = buildClientSchema(schemaData.data ?? schemaData);

function render(amount, nodes = [], currencyCode = "ZAR", hasNextPage = false) {
  return renderToStaticMarkup(createElement(OrderSavings, {
    order: {
      discountInformation: { totalDiscounts: { amount, currencyCode } },
      discountApplications: { nodes, pageInfo: { hasNextPage } },
    },
  })).replace(/[\u00a0\u202f]/g, " ");
}

test("order savings use the returned total and distinguish codes from automatic titles", () => {
  const html = render("123.45", [
    { __typename: "DiscountCodeApplication", code: "CLUB10" },
    { __typename: "AutomaticDiscountApplication", title: "Trailhead Kit Deal" },
  ]);
  assert.match(html, /Savings: R 123,45/);
  assert.match(html, /Code: CLUB10/);
  assert.match(html, /Automatic: Trailhead Kit Deal/);
});

test("an undiscounted order displays zero without inventing a code", () => {
  const html = render("0.00");
  assert.match(html, /Savings: R 0,00/);
  assert.doesNotMatch(html, /CLUB10|Code:|Automatic:/);
});

test("order savings preserve the order currency", () => {
  assert.match(render("20.00", [], "USD"), /Savings: US\$20,00/);
});

test("repeated applications produce one readable label and preserve the server total", () => {
  const discount = { __typename: "DiscountCodeApplication", code: " CLUB10 " };
  const html = render("350.00", [discount, discount, { __typename: "ManualDiscountApplication", title: "Service credit" }]);
  assert.equal((html.match(/Code: CLUB10/g) ?? []).length, 1);
  assert.match(html, /Discount: Service credit/);
  assert.match(html, /Savings: R 350,00/);
});

test("missing discount details do not claim zero savings", () => {
  const html = renderToStaticMarkup(createElement(OrderSavings, { order: {} }));
  assert.match(html, /Discount details are unavailable/);
  assert.doesNotMatch(html, /Savings:|R 0/);
});

test("discount names are escaped and a truncated name list is disclosed", () => {
  const html = render("10.00", [{ __typename: "AutomaticDiscountApplication", title: "<script>alert(1)</script>" }], "ZAR", true);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Additional discounts are included in the savings total/);
});

test("the full account query is valid against the installed Customer Account schema", () => {
  assert.deepEqual(validate(schema, parse(query)).map((error) => error.message), []);
});

test("a misspelt order discount field fails schema validation", () => {
  const broken = query.replace("discountInformation", "discountInformations");
  assert.notEqual(broken, query);
  const errors = validate(schema, parse(broken));
  assert.ok(errors.some((error) => error.message.includes('Cannot query field "discountInformations"')));
});

test("account setup rejects HTTP, localhost, short secrets and mock data before creating a client", async () => {
  const env = {
    SHOP_ID: "123456789",
    PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID: "synthetic-client",
    PRIVATE_STOREFRONT_API_TOKEN: "synthetic-test-token",
    PUBLIC_STORE_DOMAIN: "synthetic-trailhead.myshopify.com",
    SESSION_SECRET: "synthetic-session-secret-for-tests-only",
  };
  for (const [url, overrides] of [
    ["http://local.tryhydrogen.dev:5173/account", {}],
    ["https://localhost:5173/account", {}],
    ["https://shop.localhost:5173/account", {}],
    ["https://local.tryhydrogen.dev:5173/account", { SESSION_SECRET: "short" }],
    ["https://local.tryhydrogen.dev:5173/account", { MOCK_SHOP: "1" }],
    ["https://local.tryhydrogen.dev:5173/account", { PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID: "" }],
  ]) {
    assert.equal(await createRequestCustomerAccount(new Request(url), { ...env, ...overrides }, {}), undefined);
  }
});
