import { gql } from '@shopify/hydrogen';
import { retrySitemap, sitemapIndex, unavailableSitemap, xmlResponse } from '~/lib/sitemap';
import { storefrontClientContext } from '~/lib/storefront';
import type { Route } from './+types/sitemap-index';
const SITEMAP_INDEX_QUERY = gql(`
  query LaunchSitemapIndex {
    products: sitemap(type: PRODUCT) { pagesCount { count } }
    collections: sitemap(type: COLLECTION) { pagesCount { count } }
  }
`);
export async function loader({ context, request }: Route.LoaderArgs) {
  try {
    const client = context.get(storefrontClientContext);
    const counts = await retrySitemap(async () => {
      const {data} = await client.graphql(SITEMAP_INDEX_QUERY);
      const products = data?.products.pagesCount?.count;
      const collections = data?.collections.pagesCount?.count;
      return products == null || collections == null ? null : {products, collections};
    });
    return xmlResponse(sitemapIndex(new URL(request.url).origin, counts));
  } catch {
    return unavailableSitemap();
  }
}
