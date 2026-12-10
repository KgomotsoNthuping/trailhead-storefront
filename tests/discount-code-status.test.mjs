import assert from "node:assert/strict";
import test from "node:test";
import {
  CLUB_DISCOUNT_CODE,
  getDiscountCodeStatus,
} from "../app/lib/discount-code-status.ts";

test("pending beats both optimistic rejection and stale applicability", () => {
  for (const code of ["WELCOME10", CLUB_DISCOUNT_CODE]) {
    for (const applicable of [true, false, null, undefined]) {
      assert.deepEqual(
        getDiscountCodeStatus({code, applicable, pending: true}),
        {status: "checking", message: "Checking…"},
        `${code}: pending with applicable ${applicable}`,
      );
    }
  }
});

test("cart revalidation hides the previous applicability result", () => {
  for (const applicable of [true, false]) {
    assert.deepEqual(
      getDiscountCodeStatus({code: "WELCOME10", applicable, revalidating: true}),
      {status: "checking", message: "Checking…"},
    );
  }
});

test("a pending request stays checking before a code value arrives", () => {
  assert.equal(getDiscountCodeStatus({pending: true}).status, "checking");
  assert.equal(getDiscountCodeStatus({revalidating: true}).status, "checking");
});

test("a settled ordinary code reports Shopify's explicit boolean result", () => {
  assert.deepEqual(
    getDiscountCodeStatus({code: "WELCOME10", applicable: true}),
    {status: "applied", message: "Applied"},
  );
  assert.deepEqual(
    getDiscountCodeStatus({code: "WELCOME10", applicable: false}),
    {status: "not-applicable", message: "Doesn't apply to this cart."},
  );
});

test("CLUB10 never promises the cart flag proves checkout eligibility", () => {
  for (const code of [CLUB_DISCOUNT_CODE, "club10", "  ClUb10  "]) {
    for (const applicable of [true, null, undefined]) {
      assert.deepEqual(
        getDiscountCodeStatus({code, applicable}),
        {
          status: "checkout-confirmation",
          message: "Members' code: confirmed at checkout.",
        },
      );
    }
  }
});

test("an explicit CLUB10 rejection is shown after pending clears", () => {
  assert.deepEqual(
    getDiscountCodeStatus({code: "club10", applicable: false}),
    {status: "not-applicable", message: "Doesn't apply to this cart."},
  );
});

test("unknown or malformed applicability never becomes Applied", () => {
  for (const applicable of [undefined, null, "true", "false", 1, 0]) {
    assert.deepEqual(
      getDiscountCodeStatus({code: "WELCOME10", applicable}),
      {
        status: "checkout-confirmation",
        message: "Discount confirmed at checkout.",
      },
    );
  }
});

test("missing, blank and malformed codes prompt for a code", () => {
  for (const input of [
    undefined,
    null,
    {},
    {code: ""},
    {code: "   ", applicable: true},
    {code: null, applicable: true},
    {code: 10, applicable: true},
  ]) {
    assert.deepEqual(getDiscountCodeStatus(input), {
      status: "not-applicable",
      message: "Enter a discount code.",
    });
  }
});

test("client-side customer data cannot grant or override eligibility", () => {
  const customer = {tags: ["club-member"], amountSpent: 10000};
  assert.deepEqual(
    getDiscountCodeStatus({code: CLUB_DISCOUNT_CODE, applicable: false, customer}),
    {status: "not-applicable", message: "Doesn't apply to this cart."},
  );
  assert.equal(
    getDiscountCodeStatus({code: CLUB_DISCOUNT_CODE, applicable: true, customer}).status,
    "checkout-confirmation",
  );
});

test("each cart update determines the message without keeping a stale result", () => {
  const snapshots = [
    {code: "WELCOME10", applicable: true},
    {code: "WELCOME10", applicable: true, pending: true},
    {code: "WELCOME10", applicable: false},
    {code: "WELCOME10", applicable: false, revalidating: true},
    {code: "WELCOME10", applicable: true},
  ];
  assert.deepEqual(snapshots.map((input) => getDiscountCodeStatus(input).status), [
    "applied",
    "checking",
    "not-applicable",
    "checking",
    "applied",
  ]);
});

test("normalization leaves the caller's data unchanged", () => {
  const input = Object.freeze({code: "  club10  ", applicable: true});
  const first = getDiscountCodeStatus(input);
  assert.deepEqual(input, {code: "  club10  ", applicable: true});
  first.message = "Changed by a caller";
  assert.deepEqual(getDiscountCodeStatus(input), {
    status: "checkout-confirmation",
    message: "Members' code: confirmed at checkout.",
  });
});
