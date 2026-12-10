export const CLUB_DISCOUNT_CODE = "CLUB10";

export type DiscountCodeStatusInput = {
  code?: string | null;
  applicable?: boolean | null;
  pending?: boolean;
  revalidating?: boolean;
};

export type DiscountCodeStatus = {
  status: "checking" | "not-applicable" | "checkout-confirmation" | "applied";
  message: string;
};

export function getDiscountCodeStatus(
  input?: DiscountCodeStatusInput | null,
): DiscountCodeStatus {
  if (input?.pending === true || input?.revalidating === true) {
    return {status: "checking", message: "Checking…"};
  }

  const code = typeof input?.code === "string" ? input.code.trim() : "";

  if (!code) {
    return {status: "not-applicable", message: "Enter a discount code."};
  }

  if (input?.applicable === false) {
    return {status: "not-applicable", message: "Doesn't apply to this cart."};
  }

  if (code.toUpperCase() === CLUB_DISCOUNT_CODE) {
    return {
      status: "checkout-confirmation",
      message: "Members' code: confirmed at checkout.",
    };
  }

  if (input?.applicable !== true) {
    return {
      status: "checkout-confirmation",
      message: "Discount confirmed at checkout.",
    };
  }

  return {status: "applied", message: "Applied"};
}
