export function shopifyImageAtWidth(source: string, width: number): string {
  if (!Number.isInteger(width) || width < 1 || width > 5760) return source;
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.shopify.com' || !url.pathname.startsWith('/s/files/')) return source;
    if (['crop','height','width'].some(key => url.searchParams.has(key))) return source;
    url.searchParams.set('width', String(width));
    return url.href;
  } catch { return source; }
}
export function shopifySrcSet(source: string, widths: readonly number[]): string | undefined {
  const unique = [...new Set(widths)].filter(width => Number.isInteger(width) && width > 0 && width <= 5760).sort((a,b)=>a-b);
  if (!unique.length) return undefined;
  const candidates = unique.map(width => ({width,url:shopifyImageAtWidth(source,width)}));
  if (candidates.some(candidate=>candidate.url===source)) return undefined;
  return candidates.map(({width,url})=>`${url} ${width}w`).join(', ');
}
