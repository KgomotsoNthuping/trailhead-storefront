const fs = require("node:fs");
const path = require("node:path");
const taskProcess = require("node:process");
const { parseEnv } = require("node:util");

function readStorefrontEnvironment(root, overrides) {
  const values = Object.create(null);
  for (const name of [
    ".env",
    ".env.local",
    ".env.development",
    ".env.development.local",
  ]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    try {
      Object.assign(values, parseEnv(fs.readFileSync(file, "utf8")));
    } catch {
      throw new Error(`Could not read ${name}.`);
    }
  }
  for (const key of [
    "PUBLIC_STORE_DOMAIN",
    "PRIVATE_STOREFRONT_API_TOKEN",
    "PUBLIC_STOREFRONT_ID",
    "MOCK_SHOP",
  ])
    if (overrides[key] !== undefined) values[key] = overrides[key];
  return values;
}

function inspectStorefrontEnvironment(values) {
  if (values.MOCK_SHOP === "1")
    throw new Error(
      "MOCK_SHOP=1 forces demo data. Clear that setting before using your Trailhead store.",
    );
  const rawDomain = values.PUBLIC_STORE_DOMAIN;
  if (typeof rawDomain !== "string" || !rawDomain.trim())
    throw new Error(
      "PUBLIC_STORE_DOMAIN is missing. Link the storefront and pull its environment variables.",
    );
  let store;
  try {
    store = new URL(
      rawDomain.includes("://")
        ? rawDomain.trim()
        : `https://${rawDomain.trim()}`,
    );
  } catch {
    throw new Error("PUBLIC_STORE_DOMAIN must contain a valid store hostname.");
  }
  if (
    store.protocol !== "https:" ||
    store.username ||
    store.password ||
    store.port ||
    store.pathname !== "/" ||
    store.search ||
    store.hash ||
    !store.hostname.includes(".") ||
    /^\d+(?:\.\d+){3}$/.test(store.hostname)
  )
    throw new Error(
      "PUBLIC_STORE_DOMAIN must identify an HTTPS store host without credentials, a port or a path.",
    );
  if (store.hostname === "mock.shop" || store.hostname.endsWith(".mock.shop"))
    throw new Error(
      "The storefront is using demo data. Link your Trailhead storefront and pull its environment variables.",
    );
  const token = values.PRIVATE_STOREFRONT_API_TOKEN;
  if (
    typeof token !== "string" ||
    !token.trim() ||
    ["undefined", "null"].includes(token.trim())
  )
    throw new Error(
      "PRIVATE_STOREFRONT_API_TOKEN is missing. Complete the linked storefront's local environment setup.",
    );
  return {
    configured: true,
    analyticsIdPresent: Boolean(values.PUBLIC_STOREFRONT_ID?.trim()),
  };
}

module.exports = { inspectStorefrontEnvironment, readStorefrontEnvironment };

if (require.main === module) {
  try {
    if (taskProcess.argv.length !== 2)
      throw new Error(
        "Run node scripts/check-storefront-env.cjs from the storefront folder.",
      );
    const values = readStorefrontEnvironment(
      taskProcess.cwd(),
      taskProcess.env,
    );
    const result = inspectStorefrontEnvironment(values);
    console.log(
      `Store variables are configured for a non-demo host. Analytics ID present: ${result.analyticsIdPresent}.`,
    );
    console.log(
      "No API request was made. Open the storefront to confirm your Trailhead catalog.",
    );
  } catch (error) {
    console.error(error.message);
    taskProcess.exitCode = 1;
  }
}
