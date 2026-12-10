import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EMPTY_CART_DATA, createCartFormRegister, parseCartRequest } from "@shopify/hydrogen";
import ts from "typescript";
import { CartProvider } from "../app/lib/cart.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = mkdtempSync(`${root}.cart-controls-test-`);
const compiledPath = `${temporary}/CartDiscounts.mjs`;
const source = readFileSync(new URL("../app/components/CartDiscounts.tsx", import.meta.url), "utf8")
  .replace('"~/lib/cart"', JSON.stringify(new URL("../app/lib/cart.ts", import.meta.url).href))
  .replace('"~/lib/discount-code-status"', JSON.stringify(new URL("../app/lib/discount-code-status.ts", import.meta.url).href));
let CartDiscounts;
try {
  writeFileSync(compiledPath, ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText);
  ({ CartDiscounts } = await import(pathToFileURL(compiledPath).href));
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

function render(codes, twice = false) {
  const cart = { ...EMPTY_CART_DATA, id: "gid://shopify/Cart/synthetic", discountCodes: codes };
  return renderToStaticMarkup(createElement(
    CartProvider,
    { initialData: { cart } },
    createElement(CartDiscounts),
    twice ? createElement(CartDiscounts) : null,
  ));
}

test("server HTML submits one code at a time through the existing cart endpoint", () => {
  const html = render([{ code: "WELCOME10", applicable: true }, { code: "CLUB10", applicable: true }]);
  assert.equal((html.match(/action="\/api\/cart"/g) ?? []).length, 3);
  assert.equal((html.match(/method="post"/gi) ?? []).length, 3);
  assert.match(html, /<button(?=[^>]*name="intent")(?=[^>]*value="discount-apply")[^>]*>/);
  assert.equal((html.match(/value="discount-remove"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /discount-update|disabled=/);
  assert.match(html, /value="WELCOME10"/);
  assert.match(html, /value="CLUB10"/);
});

test("settled code messages distinguish native rejection, approval and member confirmation", () => {
  const html = render([
    { code: "WELCOME10", applicable: true },
    { code: "INVALID", applicable: false },
    { code: "CLUB10", applicable: true },
  ]);
  assert.match(html, />Applied</);
  assert.match(html, /Doesn&#x27;t apply to this cart\./);
  assert.match(html, /Members&#x27; code: confirmed at checkout\./);
});

test("drawer and page controls have unique labels and hint IDs when rendered together", () => {
  const html = render([], true);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  const labels = [...html.matchAll(/\sfor="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(labels.length, 2);
  assert.ok(labels.every((id) => ids.includes(id)));
});

test("customer-entered code text is escaped in the HTML", () => {
  const html = render([{ code: '<img src=x onerror="alert(1)">', applicable: false }]);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img/);
});

test("the installed SDK parses the same apply and remove fields without replacing the list", async () => {
  const register = createCartFormRegister();
  for (const intent of ["discount-apply", "discount-remove"]) {
    const action = register(intent);
    const field = register("discountCode", { value: "CLUB10" });
    const request = new Request("https://store.example/api/cart", {
      method: "POST",
      body: new URLSearchParams({ [action.name]: action.value, [field.name]: field.value }),
    });
    const parsed = await parseCartRequest(request);
    assert.equal(parsed.action.intent, intent);
    assert.doesNotMatch(JSON.stringify(parsed.action), /discount-update/);
    assert.match(JSON.stringify(parsed.action), /CLUB10/);
  }
});
