const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

const key = 'PRIVATE_STOREFRONT_API_TOKEN';
const root = process.cwd();
const client = path.join(root, 'dist', 'client');
const tokens = new Set();
const addToken = (value) => {
  if (typeof value === 'string' && value.trim()) tokens.add(value.trim());
};

function scan(directory) {
  let files = 0;
  let matches = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const result = scan(file);
      files += result.files;
      matches += result.matches;
    } else if (entry.isFile()) {
      files++;
      const bytes = fs.readFileSync(file);
      if ([...tokens].some((token) => bytes.includes(Buffer.from(token)))) matches++;
    } else {
      throw new Error('Unexpected build entry');
    }
  }
  return { files, matches };
}

try {
  addToken(process.env[key]);
  for (const filename of ['.env', '.env.local', '.env.production', '.env.production.local', '.env.development', '.env.development.local']) {
    const file = path.join(root, filename);
    if (fs.existsSync(file)) addToken(parseEnv(fs.readFileSync(file, 'utf8'))[key]);
  }
  if (!tokens.size) {
    console.error('FAIL: No private Storefront token available for comparison. Pull the real storefront environment first.');
    process.exitCode = 1;
  } else if (!fs.existsSync(client) || !fs.statSync(client).isDirectory()) {
    console.error('FAIL: dist/client is missing. Run npm run build first.');
    process.exitCode = 1;
  } else {
    const { files, matches } = scan(client);
    if (!files) {
      console.error('FAIL: dist/client contains no files.');
      process.exitCode = 1;
    } else if (matches) {
      console.error(`FAIL: A configured private Storefront token was found in ${matches} client file(s). Rotate the exposed token and rebuild. Token value withheld.`);
      process.exitCode = 1;
    } else {
      console.log(`PASS: No configured private Storefront token found in ${files} client file(s).`);
    }
  }
} catch {
  console.error('FAIL: Could not safely complete the client-token scan. Check environment and build-file access.');
  process.exitCode = 1;
}
