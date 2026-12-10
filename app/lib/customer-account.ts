import { createCartServerHandlers, type CartServerHandlersWithCustomerSession, type ShopifyRequestContext } from "@shopify/hydrogen";
import {
  createCustomerAccountClient,
  createCustomerAccountServerHandlers,
  createCustomerSession,
  type CustomerAccountClient,
  type CustomerSession,
  type WritableCustomerSessionManager,
} from "@shopify/hydrogen/customer-account";
import { createContext } from "react-router";

import type { Env } from "~/lib/env";
import { createRequestSessionManager } from "~/lib/session";
import { shouldUseMockShop } from "~/lib/shop";

export type CustomerAccount = {
  client: CustomerAccountClient;
  session: CustomerSession;
  sessionManager: WritableCustomerSessionManager;
  requestContext: ShopifyRequestContext;
  cartHandlers: CartServerHandlersWithCustomerSession;
};

export const customerAccountContext = createContext<CustomerAccount | null>(null);

let cached:
  | {
      key: string;
      session: ReturnType<typeof createCustomerSession>;
      handlers: ReturnType<typeof createCustomerAccountServerHandlers>;
      cartHandlers: CartServerHandlersWithCustomerSession;
    }
  | undefined;

export async function createRequestCustomerAccount(
  request: Request,
  env: Env,
  requestContext: ShopifyRequestContext,
) {
  const {
    SHOP_ID: shopId,
    PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID: customerAccountApiClientId,
    SESSION_SECRET: sessionSecret,
  } = env;
  if (shouldUseMockShop(env) || !shopId || !customerAccountApiClientId || !sessionSecret || sessionSecret.length < 32) return;
  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname.endsWith(".localhost")) return;

  const key = `${shopId}:${customerAccountApiClientId}`;
  if (cached?.key !== key) {
    const session = createCustomerSession({ shopId, customerAccountApiClientId });
    const cartHandlers = createCartServerHandlers({ customerSession: session });
    const handlers = createCustomerAccountServerHandlers({
      customerSession: session,
      cartServerHandlers: cartHandlers,
      defaultPostLoginRedirectPathname: "/account",
    });
    cached = { key, session, handlers, cartHandlers };
  }

  return {
    handlers: cached.handlers,
    cartHandlers: cached.cartHandlers,
    customerAccount: {
      client: createCustomerAccountClient({ shopId, requestContext }),
      session: cached.session,
      sessionManager: await createRequestSessionManager(request, sessionSecret),
      requestContext,
      cartHandlers: cached.cartHandlers,
    } satisfies CustomerAccount,
  };
}
