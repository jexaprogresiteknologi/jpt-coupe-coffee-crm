/**
 * The Runchise endpoints the CRM uses, and the shapes it expects back.
 *
 * UNVERIFIED: written from docs/runchise-api-reference.md, a second-hand summary. Field names marked
 * "assumed" do not appear there. `npm run runchise:check` compares them with the live account.
 * Shapes are lenient about extra fields and strict about the few the CRM depends on.
 */
import { z } from "zod";
import type { Client } from "./client";
import { decimalToInt } from "./money";

const id = z.union([z.number().int(), z.string().regex(/^\d+$/).transform(Number)]);
const decimal = z.union([z.string(), z.number()]).transform(decimalToInt);

const Customer = z.looseObject({
  id,
  phone_number: z.string().nullish(),
  phone_number_country_code: z.union([z.number(), z.string()]).nullish(),
  status: z.string().nullish(),
});
export type RunchiseCustomer = z.infer<typeof Customer>;

const SaleLine = z.looseObject({
  product_id: id.nullish(),
  product_category_id: id.nullish(), // assumed on sale lines
  quantity: decimal.nullish(), // assumed
  qty: decimal.nullish(), // assumed alternative
  price: decimal.nullish(), // assumed
  sell_price: decimal.nullish(), // assumed alternative
  product_price: decimal.nullish(),
});

export const SaleShape = z.looseObject({
  id: z.union([z.number().int(), z.string().min(1)]).transform(String),
  status: z.string(),
  sales_no: z.string().nullish(),
  receipt_no: z.string().nullish(),
  sales_time: z.string().nullish(),
  cashier_employee_fullname: z.string().nullish(),
  total_sales: decimal.nullish(),
  total_refund: decimal.nullish(),
  // The reference lists only customer_name on a sale. Spike S-02 must find where the id is.
  customer_id: id.nullish(), // assumed
  customer: z.looseObject({ id }).nullish(), // assumed alternative
  food_delivery_order: z.looseObject({}).nullish(),
  sale_detail_transactions: z.array(SaleLine).nullish(),
  applied_promos: z.array(z.unknown()).nullish(),
});
export type RunchiseSale = z.infer<typeof SaleShape>;

/** The list key is assumed to follow the reference's "plural key plus paging" convention. */
export const SaleList = z.looseObject({ sale_transactions: z.array(SaleShape) });
const CustomerList = z.looseObject({ customers: z.array(Customer) });
const CustomerOne = z.looseObject({ customer: Customer });
/** One sale may come wrapped in `sale_transaction` or bare. */
export const unwrapSale = (body: unknown): unknown =>
  (body as { sale_transaction?: unknown } | null | undefined)?.sale_transaction ?? body;

/** Totals for a span of days, at most 14. UNVERIFIED: whether `sales_count` includes voids. */
const SalesSummary = z.looseObject({ sales_count: decimal });

/** UNVERIFIED: the list key follows the same convention. */
const PromoCodeList = z.looseObject({ promo_codes: z.array(z.looseObject({ id, code: z.string() })) });

/** UNVERIFIED: the list key follows the reference's "plural key" convention. */
const CategoryList = z.looseObject({ product_categories: z.array(z.looseObject({ id, name: z.string() })) });

const PromoCodeCreated = z.looseObject({
  generated_ids: z.array(id),
  success_count: z.number().int(),
});

export type CustomerChanges = {
  name: string;
  email: string;
  phone_number: string;
  phone_number_country_code: number;
};

export type NewCustomer = { name: string; phoneNumber: string; email: string };

export type RunchiseApi = ReturnType<typeof createApi>;

export function createApi(client: Client) {
  return {
    async findCustomersByPhone(phone: string) {
      return (await client.request("GET", "/customers", CustomerList, { query: { phone_number: phone } })).customers;
    },

    async createCustomer(locationId: number, input: NewCustomer) {
      const body = {
        customer: {
          name: input.name,
          phone_number: input.phoneNumber,
          phone_number_country_code: 62,
          email: input.email,
          dob: null,
          gender: "unknown",
        },
        owner_location_id: locationId,
      };
      return (await client.request("POST", `/locations/${locationId}/customers`, CustomerOne, { body })).customer;
    },

    /** One page of sales. Dates are YYYY-MM-DD; the window may span at most 7 days. */
    async listSales(q: { locationId: number; startDate: string; endDate: string; lastId?: string }) {
      return (
        await client.request("GET", "/sale_transactions/summaries", SaleList, {
          query: {
            location_id: q.locationId,
            start_date: q.startDate,
            end_date: q.endDate,
            show_sale_details: true,
            show_payments: false,
            item_per_page: 100,
            last_id: q.lastId,
          },
        })
      ).sale_transactions;
    },

    /**
     * One customer's sales, for the backup sync. That the filter is honoured is unverified, so
     * callers must check it (`customerFilterWorks`) before trusting what comes back.
     */
    async listCustomerSales(q: { locationId: number; customerId: number; startDate: string; endDate: string; page: number }) {
      return (
        await client.request("GET", "/sale_transactions", SaleList, {
          query: {
            location_id: q.locationId,
            customer_id: q.customerId,
            start_date: q.startDate,
            end_date: q.endDate,
            page: q.page,
            item_per_page: 100,
          },
        })
      ).sale_transactions;
    },

    async salesCount(q: { locationId: number; startDate: string; endDate: string }): Promise<number> {
      const query = { location_id: q.locationId, start_date: q.startDate, end_date: q.endDate };
      return (await client.request("GET", "/sale_transactions/summary", SalesSummary, { query })).sales_count;
    },

    async listCategories(): Promise<{ id: number; name: string }[]> {
      const query = { type: "product_category" };
      const body = await client.request("GET", "/product_categories", CategoryList, { query });
      return body.product_categories.map(({ id, name }) => ({ id, name }));
    },

    async getSale(saleId: string): Promise<RunchiseSale> {
      const path = `/sale_transactions/${encodeURIComponent(saleId)}`;
      return client.request("GET", path, z.preprocess(unwrapSale, SaleShape));
    },

    async listVoidSales(q: { locationId: number; startDate: string; endDate: string; page: number }) {
      return (
        await client.request("GET", "/sale_transactions", SaleList, {
          query: {
            location_id: q.locationId,
            start_date: q.startDate,
            end_date: q.endDate,
            status: "void",
            page: q.page,
            item_per_page: 100,
          },
        })
      ).sale_transactions;
    },

    /** One single-use code, for rewards entered in the cashier app. */
    async createPromoCode(promoId: number, code: string) {
      return client.request("POST", `/promos/${promoId}/promo_codes`, PromoCodeCreated, {
        body: { source: "array", promo_codes: [{ code, maximum_usage: 1 }] },
      });
    },

    async findPromoCode(promoId: number, code: string): Promise<number | null> {
      const query = { keyword: code, item_per_page: 25 };
      const body = await client.request("GET", `/promos/${promoId}/promo_codes`, PromoCodeList, { query });
      return body.promo_codes.find((c) => c.code === code)?.id ?? null;
    },

    /**
     * Changes some fields of a customer. The update takes the same body as create, so the current
     * values are read first and sent back: leaving one out might clear it (UNVERIFIED).
     */
    async updateCustomer(locationId: number, customerId: number, changes: CustomerChanges) {
      const path = `/locations/${locationId}/customers/${customerId}`;
      const { customer } = await client.request("GET", path, CustomerOne);
      const current = customer as Record<string, unknown>;
      const keep = ["name", "phone_number", "phone_number_country_code", "address", "city", "province", "country",
        "postal_code", "email", "gender", "dob"];
      const body = {
        customer: {
          ...Object.fromEntries(keep.filter((key) => current[key] !== undefined).map((key) => [key, current[key]])),
          ...changes,
        },
      };
      await client.raw("PATCH", path, { body });
    },

    async archiveCustomer(locationId: number, customerId: number) {
      await client.raw("PATCH", `/locations/${locationId}/customers/${customerId}/archive`);
    },

    async deactivatePromoCode(promoId: number, promoCodeId: number) {
      await client.raw("PATCH", `/promos/${promoId}/promo_codes/${promoCodeId}/deactivate`);
    },
  };
}
