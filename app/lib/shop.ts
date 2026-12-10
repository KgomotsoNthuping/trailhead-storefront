import { defineShopifyI18n } from "@shopify/hydrogen";
import type { ShopAnalytics, ShopifyScriptsShop } from "@shopify/hydrogen";

export const storefrontConfig = {
  storeDomain: "hydrogen-preview.myshopify.com",
} as const;

export const i18n = defineShopifyI18n({
  defaultLocale: { country: "ZA", language: "EN" },
});

export function shouldUseMockShop(
  env: Pick<Env, "MOCK_SHOP" | "PRIVATE_STOREFRONT_API_TOKEN" | "PUBLIC_STORE_DOMAIN">,
): boolean {
  return (
    env.MOCK_SHOP === "1" ||
    !env.PRIVATE_STOREFRONT_API_TOKEN ||
    isMockShopDomain(env.PUBLIC_STORE_DOMAIN)
  );
}

export const MOCK_SHOP_DOMAIN = "mock.shop";

export function isMockShopDomain(domain: string | undefined): domain is string {
  return domain === MOCK_SHOP_DOMAIN || Boolean(domain?.endsWith(`.${MOCK_SHOP_DOMAIN}`));
}

export function getMockShopDomain(env: Pick<Env, "PUBLIC_STORE_DOMAIN">): string {
  return isMockShopDomain(env.PUBLIC_STORE_DOMAIN) ? env.PUBLIC_STORE_DOMAIN : MOCK_SHOP_DOMAIN;
}

export function getStoreDomain(env: Pick<Env, "PUBLIC_STORE_DOMAIN">): string {
  return env.PUBLIC_STORE_DOMAIN || storefrontConfig.storeDomain;
}

export type ShopIdentity = {
  scriptShop: ShopifyScriptsShop;
  analyticsShop: ShopAnalytics;
  shopifyAnalytics: boolean;
};

export function resolveShopIdentity(
  env: Pick<
    Env,
    "MOCK_SHOP" | "PRIVATE_STOREFRONT_API_TOKEN" | "PUBLIC_STORE_DOMAIN" | "PUBLIC_STOREFRONT_ID"
  >,
  shopId: string,
): ShopIdentity {
  if (shouldUseMockShop(env)) {
    return {
      scriptShop: { shopId, storefrontId: "", myshopifyDomain: getMockShopDomain(env) },
      analyticsShop: { shopId, channel: "headless" },
      shopifyAnalytics: false,
    };
  }

  const storefrontId = env.PUBLIC_STOREFRONT_ID ?? "";
  return {
    scriptShop: { shopId, storefrontId, myshopifyDomain: getStoreDomain(env) },
    analyticsShop: storefrontId
      ? { shopId, channel: "hydrogen", storefrontId }
      : { shopId, channel: "headless" },
    shopifyAnalytics: storefrontId !== "",
  };
}

export const analyticsConsent = {
  mode: "default-banner",
  country: "ZA",
  language: "EN",
} as const;

export function getPrivateStorefrontToken(env: Pick<Env, "PRIVATE_STOREFRONT_API_TOKEN">): string {
  const token = env.PRIVATE_STOREFRONT_API_TOKEN;
  if (!token) {
    throw new Error(
      "PRIVATE_STOREFRONT_API_TOKEN is required for SSR requests against a real store. " +
        "Set it in your environment (see .env.example), or run with MOCK_SHOP=1 for the tokenless mock.shop demo.",
    );
  }
  return token;
}

const BUYER_IP_HEADERS = ["oxygen-buyer-ip", "cf-connecting-ip", "x-forwarded-for"] as const;
export const DEVELOPMENT_BUYER_IP = "127.0.0.1";

export function getBuyerIp(headers: Pick<Headers, "get">): string {
  for (const header of BUYER_IP_HEADERS) {
    const ip = headers.get(header)?.split(",")[0]?.trim();
    if (ip) return ip;
  }
  if (process.env.NODE_ENV !== "production") return DEVELOPMENT_BUYER_IP;
  throw new Error(`${BUYER_IP_HEADERS.join(", ")} is required for private Storefront API clients`);
}
