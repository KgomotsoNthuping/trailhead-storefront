const fs = require("node:fs");
const path = require("node:path");

function validateClubConfiguration(config) {
  const errors = [];
  const expect = (actual, expected, message) => {
    if (actual !== expected) errors.push(message);
  };

  expect(config?.format, "manual-shopify-setup", "Use the manual Shopify setup record format.");
  expect(config?.membership?.tag, "club-member", "The membership tag must be club-member.");
  expect(config?.membership?.lifetimeSpend?.amount, "5000.00", "The lifetime spend threshold must be R5,000.");
  expect(config?.membership?.lifetimeSpend?.currencyCode, "ZAR", "Membership spend must use ZAR.");
  expect(config?.membership?.grantedBy, "Shopify Flow", "Shopify Flow must grant membership.");
  expect(config?.segment?.name, "Trail Club", "The member segment must be named Trail Club.");
  expect(config?.segment?.query, "customer_tags CONTAINS 'club-member'", "The segment must select the exact member tag.");
  expect(config?.discount?.code, "CLUB10", "The native code must be CLUB10.");
  expect(config?.discount?.type, "Amount off order", "Use an amount off order discount.");
  expect(config?.discount?.method, "Discount code", "Use a code rather than an automatic member discount.");
  expect(config?.discount?.percentage, 10, "The native percentage must be 10.");
  expect(config?.discount?.eligibility, "Customer segments", "Restrict eligibility to customer segments.");
  expect(config?.discount?.segmentName, config?.segment?.name, "The discount must target the member segment.");
  expect(config?.discount?.minimumPurchaseRequirement, "None", "Do not turn the lifetime threshold into a per-order minimum.");
  expect(config?.discount?.oncePerCustomer, false, "Members must be able to use the code on later eligible orders.");
  expect(config?.discount?.usageLimit, null, "Do not set a total usage cap for this setup.");
  for (const key of ["productDiscounts", "orderDiscounts", "shippingDiscounts"]) {
    expect(config?.discount?.combinesWith?.[key], false, `Keep ${key} combinations off for the initial checkout comparison.`);
  }
  expect(config?.workflow?.name, "Trail Club membership", "The workflow name must be Trail Club membership.");
  expect(config?.workflow?.trigger, "Order created", "Use the Order created trigger.");
  expect(config?.workflow?.refreshWaitMinutes, 1, "Use the planned one-minute refresh wait, then verify the returned spend.");
  expect(config?.workflow?.customerRequired, true, "Guard missing customers before customer actions.");
  expect(config?.workflow?.spendComparison, "Greater than or equal to", "The R5,000 boundary must be inclusive.");
  expect(config?.workflow?.skipExistingMembers, true, "Skip existing members.");
  expect(config?.workflow?.action, "Add customer tags", "Use the native Add customer tags action.");
  expect(config?.workflow?.initialState, "Draft", "Prepare the workflow as a draft before live review.");
  const gates = config?.workflow?.reviewBeforeActivation;
  for (const gate of ["qualifying-order-included-in-lifetime-spend", "guest-checkout-exclusion-verified"]) {
    if (!Array.isArray(gates) || !gates.includes(gate)) errors.push(`Keep the activation review: ${gate}.`);
  }
  const stock = config?.lowStock;
  expect(stock?.name, "Warehouse low stock", "Name the stock workflow Warehouse low stock.");
  expect(stock?.trigger, "Product variant inventory quantity changed", "Use the variant inventory-change trigger.");
  expect(stock?.inventoryScope, "Whole variant", "Use the whole-variant quantity consistently.");
  expect(stock?.conditionLogic, "AND", "Both stock conditions must be true; OR can produce repeat alerts.");
  expect(stock?.currentQuantity?.field, "productVariant.inventoryQuantity", "Read the current variant inventory quantity.");
  expect(stock?.currentQuantity?.operator, "<", "The current stock condition must be strictly below five.");
  expect(stock?.currentQuantity?.value, 5, "Use five as the current stock threshold.");
  expect(stock?.previousQuantity?.field, "inventoryQuantityPrior", "Keep the trigger's previous quantity guard.");
  expect(stock?.previousQuantity?.operator, ">=", "The previous quantity must be at least five.");
  expect(stock?.previousQuantity?.value, 5, "Use five as the previous stock threshold.");
  expect(stock?.repeatPolicy, "Once per downward crossing", "Allow another alert after restocking and a later crossing.");
  expect(stock?.notification?.action, "Send internal email", "Use the staff email action.");
  expect(stock?.notification?.recipientSource, "Fixed staff address in Shopify Flow", "Configure a fixed staff recipient in Shopify Flow.");
  expect(stock?.initialState, "Draft", "Prepare the stock workflow as a draft before native review.");
  for (const field of ["{{ product.title }}", "{{ productVariant.title }}", "{{ productVariant.inventoryQuantity }}"]) {
    if (typeof stock?.notification?.message !== "string" || !stock.notification.message.includes(field)) {
      errors.push(`Include ${field} in the staff message.`);
    }
  }
  if (typeof stock?.notification?.subject !== "string" || !stock.notification.subject.trim()) {
    errors.push("Provide a subject for the staff message.");
  }
  return errors;
}

module.exports = { validateClubConfiguration };

if (require.main === module) {
  try {
    const file = path.join(__dirname, "../config/trail-club.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    const errors = validateClubConfiguration(config);
    if (errors.length > 0) {
      for (const error of errors) process.stderr.write(`- ${error}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write("Local Trail Club configuration is consistent.\n");
      process.stdout.write(`Segment: ${config.segment.query}\n`);
      process.stdout.write(`Discount: ${config.discount.code}, ${config.discount.percentage}% off, ${config.discount.eligibility} only.\n`);
      process.stdout.write("Stock alert: current quantity < 5 AND previous quantity >= 5.\n");
      process.stdout.write("Set the fixed staff recipient in Shopify Flow; this check sends no email.\n");
      process.stdout.write("Shopify settings were not read or created. Complete the native setup in the README.\n");
    }
  } catch {
    process.stderr.write("Could not read config/trail-club.json. Restore the complete setup record and try again.\n");
    process.exitCode = 1;
  }
}
