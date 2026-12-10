const fs = require("node:fs");
const path = require("node:path");

const directory = path.join(process.cwd(), "dist/client");
const markers = ["PRIVATE_STOREFRONT", "SESSION_SECRET"].map((value) => Buffer.from(value));

function scan(root) {
  let files = 0;
  let matches = 0;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const nested = scan(file);
      files += nested.files;
      matches += nested.matches;
    } else if (entry.isFile()) {
      files++;
      const content = fs.readFileSync(file);
      if (markers.some((marker) => content.includes(marker))) matches++;
    } else {
      throw new Error("Unexpected build entry");
    }
  }
  return { files, matches };
}

try {
  if (!fs.existsSync(directory) || !fs.lstatSync(directory).isDirectory()) {
    throw new Error("Missing build directory");
  }
  const { files, matches } = scan(directory);
  if (!files) {
    process.stderr.write("FAIL: dist/client contains no files. Build the storefront first.\n");
    process.exitCode = 1;
  } else if (matches) {
    process.stderr.write(`FAIL: Server-only configuration identifiers were found in ${matches} client file(s). File contents withheld.\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`PASS: No private configuration identifiers found in ${files} client file(s).\n`);
  }
} catch {
  process.stderr.write("FAIL: Could not safely scan dist/client. Build first and check that it contains readable regular files.\n");
  process.exitCode = 1;
}
