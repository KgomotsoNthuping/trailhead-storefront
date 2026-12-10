const fs = require('node:fs');
const routesPath = 'app/routes.ts';
const robotsPath = 'app/routes/robots.ts';
const routes = fs.readFileSync(routesPath, 'utf8');
const robots = fs.readFileSync(robotsPath, 'utf8');
const anchor = '  route("robots.txt", "routes/robots.ts"),';
const additions = '  route("sitemap.xml", "routes/sitemap-index.ts"),\n  route("sitemap/:kind/:page", "routes/sitemap-page.ts"),';
if (!routes.includes(anchor)) throw Error('Unexpected route structure');
const hasIndex = routes.includes('"sitemap.xml"');
const hasPage = routes.includes('"sitemap/:kind/:page"');
if (hasIndex !== hasPage) throw Error('Partial sitemap integration; inspect routes.ts');
let nextRobots = robots;
if (!robots.includes('Sitemap:')) {
  if (!robots.includes('export function loader()') || !robots.includes('new Response(ROBOTS_TXT,')) throw Error('Unexpected robots route');
  nextRobots = robots.replace('export function loader()', 'export function loader({ request }: { request: Request })').replace('new Response(ROBOTS_TXT,', 'new Response(`${ROBOTS_TXT}\\nSitemap: ${new URL("/sitemap.xml", request.url).href}\\n`,');
}
fs.writeFileSync(routesPath, hasIndex ? routes : routes.replace(anchor, `${anchor}\n${additions}`));
fs.writeFileSync(robotsPath, nextRobots);
console.log('Launch sitemap integration ready.');
