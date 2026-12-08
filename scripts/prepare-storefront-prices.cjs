const fs = require("node:fs");
const path = require("node:path");
const taskProcess = require("node:process");

function replaceSetting(source, pattern, value, label) {
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1)
    throw new Error(
      `The ${label} differs from the supported template. No files were changed.`,
    );
  return source.replace(
    pattern,
    (_match, prefix, quote) => `${prefix}${quote}${value}${quote}`,
  );
}

function prepareStorefrontPrices(root = taskProcess.cwd()) {
  const packageFile = path.join(root, "package.json");
  if (!fs.existsSync(packageFile))
    throw new Error(
      "Create the storefront through the Hydrogen channel, clone it and apply the foundation update first.",
    );
  const originalPackage = fs.readFileSync(packageFile, "utf8");
  const pkg = JSON.parse(originalPackage);
  if (
    typeof pkg.dependencies?.["@shopify/hydrogen"] !== "string" ||
    !/^[~^]?2026\.10\.\d+(?:[-+][\w.-]+)?$/.test(
      pkg.dependencies["@shopify/hydrogen"],
    ) ||
    !pkg.dependencies?.["react-router"]
  )
    throw new Error("Use the Hydrogen 2026-10 React Router storefront.");
  if (
    pkg.scripts?.["test:setup"] !==
    "node --test tests/storefront-setup.test.cjs"
  )
    throw new Error(
      "Run node scripts/prepare-storefront.cjs before preparing prices.",
    );
  for (const file of [
    "app/lib/money.ts",
    "app/lib/shop.ts",
    "tests/storefront-money.test.mjs",
  ])
    if (!fs.existsSync(path.join(root, file)))
      throw new Error(
        `The storefront update is incomplete: ${file} is missing.`,
      );
  const moneyFile = path.join(root, "app/lib/money.ts");
  const shopFile = path.join(root, "app/lib/shop.ts");
  const originalMoney = fs.readFileSync(moneyFile, "utf8");
  const originalShop = fs.readFileSync(shopFile, "utf8");
  const money = replaceSetting(
    originalMoney,
    /(\bexport\s+const\s+DEFAULT_MONEY_LOCALE\s*=\s*)(["'])(?:en-US|en-ZA)\2/g,
    "en-ZA",
    "default money locale",
  );
  const shop = replaceSetting(
    originalShop,
    /(\bi18n\s*:\s*\{\s*country\s*:\s*)(["'])(?:US|ZA)\2/g,
    "ZA",
    "default storefront country",
  );
  const additions = {
    "test:money":
      "node --experimental-strip-types --test tests/storefront-money.test.mjs",
    "test:storefront": "npm run test:setup && npm run test:money",
  };
  let packageChanged = false;
  for (const [key, command] of Object.entries(additions)) {
    if (pkg.scripts[key] !== undefined && pkg.scripts[key] !== command)
      throw new Error(
        `The existing ${key} script is customized. No files were changed.`,
      );
    if (pkg.scripts[key] !== command) packageChanged = true;
    pkg.scripts[key] = command;
  }
  if (pkg.scripts.test === undefined) {
    pkg.scripts.test = "npm run test:storefront";
    packageChanged = true;
  }
  const updates = [
    [moneyFile, originalMoney, money],
    [shopFile, originalShop, shop],
  ];
  if (packageChanged)
    updates.push([
      packageFile,
      originalPackage,
      `${JSON.stringify(pkg, null, 2)}\n`,
    ]);
  const changed = [];
  for (const [file, before, after] of updates) {
    if (before !== after) {
      fs.writeFileSync(file, after);
      changed.push(path.relative(root, file));
    }
  }
  return { changed };
}

module.exports = { prepareStorefrontPrices };

if (require.main === module) {
  try {
    if (taskProcess.argv.length !== 2)
      throw new Error(
        "Run node scripts/prepare-storefront-prices.cjs from the storefront folder.",
      );
    const result = prepareStorefrontPrices();
    console.log(
      `Prepared South African prices. Updated: ${result.changed.join(", ") || "none"}.`,
    );
  } catch (error) {
    console.error(error.message);
    taskProcess.exitCode = 1;
  }
}
