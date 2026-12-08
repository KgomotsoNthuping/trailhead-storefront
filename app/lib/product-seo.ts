export type ProductSeoSource = {
  title?: string | null;
  description?: string | null;
  seo?: { title?: string | null; description?: string | null } | null;
};

function nonEmpty(value: string | null | undefined): string | undefined {
  return value?.trim() || undefined;
}

export function getProductSeo(product: ProductSeoSource | null | undefined, shopName: string) {
  return {
    title: nonEmpty(product?.seo?.title) ?? nonEmpty(product?.title) ?? `Product · ${shopName}`,
    description: nonEmpty(product?.seo?.description) ?? nonEmpty(product?.description) ?? "",
  };
}
