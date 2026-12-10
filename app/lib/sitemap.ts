export const sitemapKinds = { products: 'PRODUCT', collections: 'COLLECTION' } as const;
export type SitemapKind = keyof typeof sitemapKinds;
export type SitemapItem = { handle: string; updatedAt: string };
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char] ?? char));
}
export function parseSitemapPage(kind: string | undefined, page: string | undefined) {
  if (!kind || !Object.hasOwn(sitemapKinds, kind) || !page || !/^[1-9]\d*\.xml$/.test(page)) return null;
  const number = Number(page.slice(0, -4));
  if (!Number.isSafeInteger(number) || number > 2147483647) return null;
  return {kind: kind as SitemapKind, page: number};
}
export function sitemapIndex(origin: string, counts: Record<SitemapKind, number>): string {
  const entries: string[] = [];
  for (const kind of Object.keys(sitemapKinds) as SitemapKind[]) {
    const count = counts[kind];
    if (!Number.isSafeInteger(count) || count < 0 || count > 50000 || entries.length + count > 50000) throw new Error('Invalid sitemap count');
    for (let page = 1; page <= count; page++) entries.push(`<sitemap><loc>${escapeXml(new URL(`/sitemap/${kind}/${page}.xml`, origin).href)}</loc></sitemap>`);
  }
  return `${declaration}\n<sitemapindex xmlns="${namespace}">${entries.join('\n')}</sitemapindex>`;
}
export function sitemapPage(origin: string, kind: SitemapKind, items: readonly SitemapItem[]): string {
  const entries = items.map(item => {
    if (!item.handle || !Number.isFinite(Date.parse(item.updatedAt))) throw new Error('Invalid sitemap resource');
    return `<url><loc>${escapeXml(new URL(`/${kind}/${encodeURIComponent(item.handle)}`, origin).href)}</loc><lastmod>${escapeXml(new Date(item.updatedAt).toISOString())}</lastmod></url>`;
  });
  return `${declaration}\n<urlset xmlns="${namespace}">${entries.join('\n')}</urlset>`;
}
export async function retrySitemap<T>(read: () => Promise<T | null | undefined>, delay: (ms: number) => Promise<unknown> = ms => new Promise(resolve => setTimeout(resolve, ms))): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await read();
      if (result != null) return result;
    } catch {}
    if (attempt < 2) await delay(300 * 2 ** attempt);
  }
  throw new Error('Sitemap data unavailable');
}
export function xmlResponse(xml: string) {
  return new Response(xml, {headers: {'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300'}});
}
export function unavailableSitemap() {
  return new Response('Sitemap temporarily unavailable', {status: 503, headers: {'Cache-Control': 'no-store', 'Retry-After': '60'}});
}
