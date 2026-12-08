const fs = require("node:fs");
const path = require("node:path");
const taskProcess = require("node:process");

function prepareStorefront(root = taskProcess.cwd()) {
  const [major, minor] = taskProcess.versions.node.split(".").map(Number);
  if (!(major === 24 || (major === 22 && minor >= 12)))
    throw new Error(
      "Use Node 24, or Node 22.12 or newer within the Node 22 release line.",
    );
  const packageFile = path.join(root, "package.json");
  if (!fs.existsSync(packageFile))
    throw new Error(
      "Run this inside the trailhead-storefront repository created by the Hydrogen channel.",
    );
  const original = fs.readFileSync(packageFile, "utf8");
  const pkg = JSON.parse(original);
  const hydrogen = pkg.dependencies?.["@shopify/hydrogen"];
  if (
    typeof hydrogen !== "string" ||
    !/^[~^]?2026\.10\.\d+(?:[-+][\w.-]+)?$/.test(hydrogen) ||
    !pkg.dependencies?.["react-router"]
  )
    throw new Error(
      "This update needs the Hydrogen 2026-10 React Router template in trailhead-storefront.",
    );
  if (
    !pkg.scripts ||
    !["dev", "build", "typecheck"].every(
      (key) => typeof pkg.scripts[key] === "string",
    )
  )
    throw new Error(
      "The generated template is incomplete: retain its dev, build and typecheck scripts.",
    );
  for (const file of [
    "server.ts",
    "app/root.tsx",
    "scripts/check-storefront-env.cjs",
    "tests/storefront-setup.test.cjs",
  ])
    if (!fs.existsSync(path.join(root, file)))
      throw new Error(
        `The storefront update is incomplete: ${file} is missing.`,
      );
  const additions = {
    "check:store": "node scripts/check-storefront-env.cjs",
    "test:setup": "node --test tests/storefront-setup.test.cjs",
  };
  for (const [key, command] of Object.entries(additions))
    if (pkg.scripts[key] !== undefined && pkg.scripts[key] !== command)
      throw new Error(
        `The existing ${key} script is customized. No files were changed.`,
      );
  for (const [key, command] of Object.entries(additions))
    pkg.scripts[key] = command;
  const packageChanged = Object.keys(additions).some(
    (key) => JSON.parse(original).scripts[key] !== additions[key],
  );
  const ignoreFile = path.join(root, ".gitignore");
  const originalIgnore = fs.existsSync(ignoreFile)
    ? fs.readFileSync(ignoreFile, "utf8")
    : "";
  const block = [".env", ".env.*", "!.env.example", "*.tsbuildinfo"].join("\n");
  const prepared = originalIgnore
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .endsWith(block);
  const ignore = prepared
    ? originalIgnore
    : `${originalIgnore}${originalIgnore.endsWith("\n") || !originalIgnore ? "" : "\n"}\n${block}\n`;
  if (packageChanged)
    fs.writeFileSync(packageFile, `${JSON.stringify(pkg, null, 2)}\n`);
  if (ignore !== originalIgnore) fs.writeFileSync(ignoreFile, ignore);
  return { packageChanged, ignoreChanged: ignore !== originalIgnore };
}

module.exports = { prepareStorefront };

if (require.main === module) {
  try {
    if (taskProcess.argv.length !== 2)
      throw new Error(
        "Run node scripts/prepare-storefront.cjs from the storefront folder.",
      );
    const result = prepareStorefront();
    console.log(
      `Prepared storefront checks. Package updated: ${result.packageChanged}. Ignore rules updated: ${result.ignoreChanged}.`,
    );
  } catch (error) {
    console.error(error.message);
    taskProcess.exitCode = 1;
  }
}
