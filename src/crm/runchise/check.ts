/**
 * Comparison of the live Runchise account with what the CRM assumes (Phase 0, S-01 to S-03).
 * Writes nothing to Runchise unless the write test is asked for. Prints field names, types and counts, never a customer's details.
 */
import type { z } from "zod";
import { normalizePhone, runchiseSearchForms } from "../members/phone";
import { createApi, SaleList, SaleShape, unwrapSale } from "./api";
import { RunchiseError, type Client } from "./client";

type Print = (line: string) => void;

/** The same stand-in id the backup sync uses. */
const NO_SUCH_CUSTOMER = 999_999_999_999;

/** Field names and types of a JSON value, without any of its values. */
export function describeShape(value: unknown, path = "", depth = 0): string[] {
  const kind = value === null ? "null" : Array.isArray(value) ? "list" : typeof value;
  const lines = path ? [`${path}: ${kind}`] : [];
  if (depth >= 3) return lines;
  if (Array.isArray(value)) {
    if (value.length > 0) lines.push(...describeShape(value[0], `${path}[]`, depth + 1));
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      lines.push(...describeShape(child, path ? `${path}.${key}` : key, depth + 1));
    }
  }
  return lines;
}

function mismatch(schema: z.ZodType, value: unknown): string | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? null : parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")} (${i.code})`).join(", ");
}

type Json = Record<string, unknown>;
const list = (value: unknown, key: string): Json[] =>
  Array.isArray((value as Json | undefined)?.[key]) ? ((value as Json)[key] as Json[]) : [];

export type CheckOptions = {
  locationId: number | null;
  /** YYYY-MM-DD, at most 7 days apart. */
  startDate: string;
  endDate: string;
  phone?: string;
  saleId?: string;
  promoId?: number;
  /** Creates one promo code and deactivates it again. Everything else only reads. */
  writeTest?: boolean;
};

export async function runCheck(client: Client, options: CheckOptions, print: Print): Promise<boolean> {
  let ok = true;
  // Whether sales name their customer, and whether they can be listed by customer: one of the two is needed.
  let salesNameCustomer: boolean | null = null;
  let filterWorks = false;
  let foundCustomer: unknown;
  const fail = (line: string) => {
    ok = false;
    print(`  FAIL ${line}`);
  };
  async function step(title: string, run: () => Promise<void>) {
    print(`\n${title}`);
    try {
      await run();
    } catch (err) {
      fail(err instanceof RunchiseError ? err.message : "the step stopped unexpectedly");
    }
  }

  await step("1. Key and outlets (GET /locations)", async () => {
    const found = await client.raw("GET", "/locations", { query: { page: 1, item_per_page: 25 } });
    const locations = list(found, "locations");
    if (locations.length === 0) return fail(`no "locations" list. Keys: ${Object.keys((found as Json) ?? {}).join(", ")}`);
    print("  OK   the key works");
    for (const l of locations) print(`       location id ${String(l.id)}: ${String(l.name)}`);
    if (!options.locationId) print("       -> put the outlet's id in RUNCHISE_LOCATION_ID and run again");
  });

  await step("2. Product categories (for the earn rule)", async () => {
    const found = await client.raw("GET", "/product_categories", { query: { item_per_page: 100 } });
    const categories = list(found, "product_categories");
    if (categories.length === 0) return fail(`no "product_categories" list. Keys: ${Object.keys((found as Json) ?? {}).join(", ")}`);
    for (const c of categories) print(`       category id ${String(c.id)}: ${String(c.name)}`);
  });

  const locationId = options.locationId;
  if (!locationId) {
    print("\nSales checks skipped: no location id yet.");
  } else {
    await step("3. Does a sale say which customer bought it? (S-02)", async () => {
      const found = await client.raw("GET", "/sale_transactions/summaries", {
        query: {
          location_id: locationId,
          start_date: options.startDate,
          end_date: options.endDate,
          show_sale_details: true,
          show_payments: false,
          item_per_page: 100,
        },
      });
      const sales = list(found, "sale_transactions");
      if (sales.length === 0) {
        print(`       response keys: ${Object.keys((found as Json) ?? {}).join(", ")}`);
        return fail("no sales listed. Make a test sale with a customer attached, then run again");
      }
      const wrong = mismatch(SaleList, found);
      if (wrong) fail(`sales do not match the expected shape: ${wrong}`);
      else print("  OK   sales match the expected shape");

      const count = (test: (s: Json) => boolean) => sales.filter(test).length;
      const withId = count((s) => s.customer_id != null || (s.customer as Json | null)?.id != null);
      print(`       sales read: ${sales.length}; with a customer id: ${withId}; with a customer name: ${count((s) => Boolean(s.customer_name))}`);
      salesNameCustomer = withId > 0;
      if (withId === 0) print("  NOTE no sale carries a customer id (see the end)");
      else print("  OK   a sale carries the customer id");

      const lines = sales.flatMap((s) => (Array.isArray(s.sale_detail_transactions) ? (s.sale_detail_transactions as Json[]) : []));
      if (lines.length === 0) fail("no sale lines returned");
      else {
        if (!lines.some((l) => l.product_category_id != null)) fail("sale lines have no product_category_id, which the earn rule needs");
        if (!lines.some((l) => l.quantity != null || l.qty != null)) fail("sale lines have no quantity or qty");
        if (!lines.some((l) => l.price != null || l.sell_price != null || l.product_price != null)) fail("sale lines have no price field the CRM knows");
      }
      const sample = sales.find((s) => s.customer_name) ?? sales[0];
      print("       fields of one sale:");
      for (const line of describeShape(sample)) print(`         ${line}`);
    });
  }

  if (options.saleId) {
    await step("4. One sale (GET /sale_transactions/:id)", async () => {
      const found = (await client.raw("GET", `/sale_transactions/${encodeURIComponent(options.saleId!)}`)) as Json;
      const sale = unwrapSale(found) as Json;
      const wrong = mismatch(SaleShape, sale);
      if (wrong) fail(`does not match the expected shape: ${wrong}`);
      for (const line of describeShape(sale)) print(`         ${line}`);
    });
  }

  if (options.phone) {
    await step("5. Which phone format finds a customer? (S-03)", async () => {
      const e164 = normalizePhone(options.phone!);
      if (!e164) return fail("that is not an Indonesian mobile number");
      let hits = 0;
      for (const [index, form] of runchiseSearchForms(e164).entries()) {
        const label = ["0812…", "812…", "+62812…"][index];
        const customers = list(await client.raw("GET", "/customers", { query: { phone_number: form } }), "customers");
        const matches = customers.filter((c) => normalizePhone(String(c.phone_number ?? "")) === e164);
        const exact = matches.length;
        foundCustomer ??= matches[0]?.id;
        print(`       searching as ${label}: ${customers.length} result(s), ${exact} with exactly this number`);
        hits += exact;
      }
      if (hits === 0) fail("no format found this customer. Check the number exists in Runchise; until it does, leave RUNCHISE_ENABLED off");
      else print("  OK   the customer can be found by phone");
    });
  }

  if (locationId && foundCustomer != null) {
    await step("6. Can sales be listed for one customer? (backup sync)", async () => {
      const query = {
        location_id: locationId,
        start_date: options.startDate,
        end_date: options.endDate,
        page: 1,
        item_per_page: 100,
      };
      const ofCustomer = async (customerId: unknown) =>
        list(await client.raw("GET", "/sale_transactions", { query: { ...query, customer_id: String(customerId) } }), "sale_transactions");

      let nobody: Json[] = [];
      try {
        nobody = await ofCustomer(NO_SUCH_CUSTOMER);
      } catch (err) {
        if (!(err instanceof RunchiseError && (err.status === 404 || err.status === 422))) throw err;
      }
      if (nobody.length > 0) return fail("the customer_id filter is ignored: sales came back for a customer who does not exist");

      const sales = await ofCustomer(foundCustomer);
      print(`       sales listed for this customer: ${sales.length}`);
      if (sales.length === 0) return fail("none listed. Attach this customer to a test sale, then run again");
      const others = sales.filter((s) => {
        const named = s.customer_id ?? (s.customer as Json | null | undefined)?.id;
        return named != null && String(named) !== String(foundCustomer);
      });
      if (others.length > 0) return fail("sales of other customers came back through the filter");
      filterWorks = true;
      print("  OK   the filter works");

      if (!sales.some((s) => Array.isArray(s.sale_detail_transactions))) {
        const one = unwrapSale(await client.raw("GET", `/sale_transactions/${encodeURIComponent(String(sales[0].id))}`)) as Json;
        if (!Array.isArray(one.sale_detail_transactions)) return fail("neither the list nor a single sale has item lines");
        print("       the list has no item lines; each new sale needs one more call");
      }
    });
  }

  if (locationId) {
    await step("7. Daily totals (for the nightly check)", async () => {
      const query = { location_id: locationId, start_date: options.endDate, end_date: options.endDate };
      const found = (await client.raw("GET", "/sale_transactions/summary", { query })) as Json;
      if (found?.sales_count === undefined) return fail(`no "sales_count". Keys: ${Object.keys(found ?? {}).join(", ")}`);
      print("  OK   totals are readable. Compare sales_count with the till: does it include cancelled sales?");
    });
  }

  await step("8. Promos (for rewards entered in the cashier app)", async () => {
    const promos = list(await client.raw("GET", "/promos"), "promos");
    if (promos.length === 0) return print("  NOTE no promos listed; create one before trying reward codes (S-04)");
    for (const promo of promos) print(`       promo id ${String(promo.id)}: ${String(promo.name)}`);
  });

  if (options.writeTest) {
    await step("9. Create and deactivate one promo code (writes to Runchise)", async () => {
      if (!options.promoId) return fail("add --promo-id <id of a test promo>");
      const api = createApi(client);
      const code = "RG-CHECK" + String(Date.now() % 10_000);
      const created = await api.createPromoCode(options.promoId, code);
      if (created.success_count !== 1) return fail("the code was not created");
      const found = await api.findPromoCode(options.promoId, code);
      if (found !== created.generated_ids[0]) fail("the code could not be found again by searching for it");
      await api.deactivatePromoCode(options.promoId, created.generated_ids[0]);
      print(`  OK   created and deactivated ${code}. Check at the till that it is refused (S-04)`);
    });
  }

  if (salesNameCustomer === false) {
    print("");
    if (filterWorks) {
      print("Sales do not name the customer, but can be listed per customer: set RUNCHISE_SYNC_MODE=by_member.");
    } else {
      fail("no sale carries a customer id. Run with --phone <test customer> to try the backup; without either, automatic stamps need another way (docs/plan/phase-0-spike.md, S-02)");
    }
  }

  return ok;
}
