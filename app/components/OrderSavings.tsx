import { formatPrice } from "~/lib/money";

type OrderDiscount = {
  __typename: string;
  code?: string | null;
  title?: string | null;
};

export type OrderSavingsData = {
  discountInformation?: {
    totalDiscounts: { amount: string; currencyCode: string };
  } | null;
  discountApplications?: {
    nodes: ReadonlyArray<OrderDiscount>;
    pageInfo?: { hasNextPage: boolean };
  } | null;
};

export function OrderSavings({ order }: { order: OrderSavingsData }) {
  const total = order.discountInformation?.totalDiscounts;
  if (!total) {
    return <p className="text-on-surface-secondary basis-full text-sm">Discount details are unavailable for this order.</p>;
  }

  const labels = new Set<string>();
  for (const discount of order.discountApplications?.nodes ?? []) {
    if (discount.__typename === "DiscountCodeApplication" && discount.code?.trim()) {
      labels.add(`Code: ${discount.code.trim()}`);
    } else if (discount.__typename === "AutomaticDiscountApplication" && discount.title?.trim()) {
      labels.add(`Automatic: ${discount.title.trim()}`);
    } else if (discount.title?.trim()) {
      labels.add(`Discount: ${discount.title.trim()}`);
    }
  }

  return (
    <div className="text-on-surface-secondary basis-full text-sm">
      <p className="text-on-surface font-medium">Savings: {formatPrice(total)}</p>
      {labels.size > 0 ? (
        <ul role="list" className="mt-1 grid gap-1">
          {[...labels].map((label) => <li key={label}>{label}</li>)}
        </ul>
      ) : null}
      {order.discountApplications?.pageInfo?.hasNextPage ? (
        <p className="mt-1 text-xs">Additional discounts are included in the savings total.</p>
      ) : null}
    </div>
  );
}
