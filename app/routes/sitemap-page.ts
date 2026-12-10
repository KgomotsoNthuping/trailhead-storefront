import { gql } from '@shopify/hydrogen';
import { parseSitemapPage, retrySitemap, sitemapKinds, sitemapPage, unavailableSitemap, xmlResponse } from '~/lib/sitemap';
import { storefrontClientContext } from '~/lib/storefront';
import type { Route } from './+types/sitemap-page';
const SITEMAP_PAGE_QUERY = gql(`
  query LaunchSitemapPage($type: SitemapType!, $page: Int!) {
    sitemap(type: $type) {
      pagesCount { count }
      resources(page: $page) {
        hasNextPage
        items { handle updatedAt }
      }
    }
  }
`);
export async function loader({ context, params, request }: Route.LoaderArgs) {
  const selected = parseSitemapPage(params.kind, params.page);
  if (!selected) return new Response('Not Found', {status: 404});
  try {
    const client = context.get(storefrontClientContext);
    const result = await retrySitemap(async () => {
      const {data} = await client.graphql(SITEMAP_PAGE_QUERY, {variables: {type: sitemapKinds[selected.kind], page: selected.page}});
      const sitemap = data?.sitemap;
      if (sitemap?.pagesCount?.count == null) return null;
      if (selected.page > sitemap.pagesCount.count) return {missing: true as const};
      if (!sitemap.resources) return null;
      return {missing: false as const, items: sitemap.resources.items};
    });
    if (result.missing) return new Response('Not Found', {status: 404});
    return xmlResponse(sitemapPage(new URL(request.url).origin, selected.kind, result.items));
  } catch {
    return unavailableSitemap();
  }
}
