import { useId, useState, type SyntheticEvent } from "react";

import { useCart, useCartForm } from "~/lib/cart";
import { getDiscountCodeStatus } from "~/lib/discount-code-status";

export function CartDiscounts() {
  const id = useId();
  const { formProps, register } = useCartForm();
  const codes = useCart((state) => state.data.discountCodes);
  const pending = useCart((state) => state.pending);
  const revalidating = useCart((state) => "revalidating" in state && state.revalidating === true);
  const errors = useCart((state) => state.errors.discountCodes);
  const networkErrors = useCart((state) => state.errors.network);
  const [inputMessage, setInputMessage] = useState("");
  const totalsPending = pending.cost ?? (pending.lines.size > 0 || pending.discountCodes.size > 0);
  const orphanedErrors = [...errors].filter(([code]) => !codes.some((item) => item.code === code));

  const prepareCode = (event: SyntheticEvent<HTMLFormElement>) => {
    const input = event.currentTarget.elements.namedItem("discountCode");
    if (!(input instanceof HTMLInputElement)) return;
    input.value = input.value.trim();
    if (!input.value) {
      event.preventDefault();
      setInputMessage("Enter a discount code.");
      input.focus();
    } else if (codes.some((item) => item.code.toUpperCase() === input.value.toUpperCase())) {
      event.preventDefault();
      setInputMessage("This code is already in your cart.");
      input.focus();
    } else {
      setInputMessage("");
    }
  };

  return (
    <section className="border-border mb-4 border-b pb-4" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="text-on-surface mb-2 text-sm font-medium">
        Discount codes
      </h3>
      <form {...formProps({ beforeSubmit: prepareCode })} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-input`} className="text-on-surface-secondary mb-1 block text-xs">
            Discount code
          </label>
          <input
            {...register("discountCode", { defaultValue: "" })}
            id={`${id}-input`}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            pattern=".*\S.*"
            aria-describedby={`${id}-hint${inputMessage ? ` ${id}-message` : ""}`}
            aria-invalid={inputMessage ? true : undefined}
            onInput={() => setInputMessage("")}
            className="border-border bg-surface text-on-surface focus-visible:outline-accent h-11 w-full rounded border px-3 text-sm focus-visible:outline focus-visible:outline-2"
          />
        </div>
        <button
          {...register("discount-apply")}
          type="submit"
          className="button-primary rounded-button h-11 px-4 text-sm font-medium"
        >
          Apply
        </button>
      </form>
      <p id={`${id}-hint`} className="text-on-surface-secondary mt-2 text-xs">
        Member discounts are confirmed at checkout.
      </p>
      {inputMessage ? <p id={`${id}-message`} className="text-critical mt-2 text-sm" role="alert">{inputMessage}</p> : null}
      <div aria-live="polite" aria-atomic="true" className="mt-3 grid gap-3">
        {codes.filter((item) => item.code).map((item, index) => {
          const status = getDiscountCodeStatus({
            code: item.code,
            applicable: item.applicable,
            pending: pending.discountCodes.has(item.code) || totalsPending,
            revalidating,
          });
          const messages = errors.get(item.code)?.userErrors ?? [];
          const errorId = `${id}-error-${index}`;
          return (
            <div key={item.code} aria-busy={status.status === "checking"}>
              <form {...formProps()} className="flex items-center justify-between gap-3">
                <input type="hidden" {...register("discountCode", { value: item.code })} />
                <div className={status.status === "checking" ? "opacity-60" : undefined}>
                  <p className="text-on-surface break-all text-sm font-medium">{item.code}</p>
                  <p className="text-on-surface-secondary text-xs">{status.message}</p>
                </div>
                <button
                  {...register("discount-remove")}
                  type="submit"
                  aria-label={`Remove discount ${item.code}`}
                  aria-describedby={messages.length > 0 ? errorId : undefined}
                  className="text-on-surface-secondary hover:text-on-surface min-h-11 shrink-0 px-2 text-xs underline"
                >
                  Remove
                </button>
              </form>
              {messages.length > 0 ? <p id={errorId} role="alert" className="text-critical mt-1 text-sm">{messages.map((error) => error.message).join(" ")}</p> : null}
            </div>
          );
        })}
      </div>
      {orphanedErrors.map(([code, group]) => group.userErrors.length > 0 ? (
        <p key={code} role="alert" className="text-critical mt-2 text-sm">
          {code ? `${code}: ` : ""}{group.userErrors.map((error) => error.message).join(" ")}
        </p>
      ) : null)}
      {networkErrors.length > 0 ? <p role="alert" className="text-critical mt-2 text-sm">{networkErrors.map((error) => error.message).join(" ")}</p> : null}
    </section>
  );
}
