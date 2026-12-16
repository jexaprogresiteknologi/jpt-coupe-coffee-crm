# Runchise POS: Public API Reference

Compiled from the official Postman documentation "API Public Runchise" (https://documenter.getpostman.com/view/32557005/2sA35D5NiP), read on 2026-12-14.
Coverage: **154 requests in 29 modules** (33 Postman folders, including sub-folders). Endpoints marked **[WIP]** are flagged "work in progress" in the source, so expect them to change.

---

## 1. Fundamentals

| Item | Value |
|---|---|
| Base URL | `https://api.runchise.com` (all paths below start with `/api/public`, which is omitted in the tables) |
| Auth | API key sent in the `Authorization` header (the value is a JWT, e.g. `Authorization: <your_api_key>`). No `Bearer` prefix is shown in the docs. |
| Rate limit | **60 requests per minute, per API key**, shared by all endpoints. A different key has its own limit. When rejected, wait and retry. |
| Standard headers | `Content-Type: application/json`, `Accept: application/json`, `X-Locale: en` (allowed: `id`, `en`, `zh`) |
| Special limits | Food-integration menu/promo sync: once per 10 min per API key. Sales endpoints cap date ranges (see section 2). |

Quick example:

```bash
curl 'https://api.runchise.com/api/public/locations?page=1&item_per_page=25' \
  -H 'Authorization: <API_KEY>' -H 'Accept: application/json' -H 'X-Locale: en'
```

### Response conventions
- Lists are wrapped in a plural key plus a `paging` object: `{ "customers": [...], "paging": { "current_page", "total_item", "next_page", "prev_page" } }`. Single records are wrapped in a singular key (`{ "customer": {...} }`).
- Money and quantities are **decimal strings** (`"10000.0"`). Timestamps are ISO 8601.
- State-changing actions (deactivate, void, approve, update stock flags) return **204 No Content**.
- Errors: `{ "message": "..." }` with 400 / 401 / 403 / 422 (documented on some endpoints only).
- Create endpoints wrap the payload in a root key (e.g. `{"customer": {...}}`, `{"product": {...}}`, `{"waste": {...}}`). Nested collections use Rails-style `*_attributes` arrays; set `"_destroy": true` on a line to remove it and send `id` to update an existing line.

### Pagination styles (they differ by endpoint)
| Style | Params | Used by |
|---|---|---|
| Page based | `page`, `item_per_page` (default 25; max 100 on loyalties/reports, 1000 on some sales/preorder lists) | most list endpoints |
| Cursor by id | `last_id` (send the last id of the previous page), `item_per_page` | preorders, sale_transactions/summaries, customer_orders, products per location, loyalty history, promo codes |
| Cursor token | `last_cursor`, `with_pagination` | table sessions |

### Multi-location filter pattern (reused widely)
`is_select_all_location` (bool), `location_ids` (comma list `"1,2,3"`), `exclude_location_ids` (comma list, only meaningful when select-all is true). Many reports also accept `location_group_ids` / `exclude_location_group_ids` / `is_select_all_location_group`.
Note: on `GET /customers`, `is_select_all_location` **defaults to true**.

### Date format gotcha (inconsistent across modules)
| Format | Where |
|---|---|
| `YYYY-MM-DD` | customers (`created_after/before`), customer_orders, sale_transactions, sale_detail_transactions, loyalty history |
| `dd/mm/yyyy` | procurement (orders, deliveries, delivery returns, stock adjustments, wastes, stock in/out), preorders, all `/report/*` endpoints, product buy price histories |

### Date range limits
| Endpoint | Limit |
|---|---|
| `GET /customer_orders` | max 7 days (default today) |
| `GET /sale_transactions`, `/sale_transactions/summaries` | max 7 days (default today) |
| `GET /sale_detail_transactions` | max 7 days from start (default today to +7 days) |
| `GET /sale_transactions/summary` | max 14 days including first day |

---

## 2. Module index

| # range | Module | Endpoints |
|---|---|---|
| 1-13 | Customers | 13 |
| 14-15 | Customer Deposit Requests [WIP] | 2 |
| 16-22 | Customer Orders (+ External Order) | 7 |
| 23-24 | Customer Preorders | 2 |
| 25-29 | Deliveries | 5 |
| 30-36 | Delivery Returns | 7 |
| 37-38 | Delivery Product Layout | 2 |
| 39-40 | Food Integrations | 2 |
| 41-45 | Locations | 5 |
| 46 | Loyalties | 1 |
| 47-51 | Option Sets | 5 |
| 52-58 | Procurement Orders | 7 |
| 59-74 | Products (+ recipes) | 16 |
| 75-81 | Product Categories | 7 |
| 82-86 | Product Units | 5 |
| 87-98 | Promos (+ promo codes) | 12 |
| 99-108 | Reports | 10 |
| 109-116 | Reservation / Table Sessions (+ Reservation Orders [WIP]) | 8 |
| 117 | Sale Detail Transactions | 1 |
| 118-122 | Sale Transactions | 5 |
| 123-127 | Stock Adjustments | 5 |
| 128 | Sub Brands | 1 |
| 129-135 | Webhooks | 7 |
| 136-138 | Vendors | 3 |
| 139-145 | Wastes | 7 |
| 146-150 | Stock In / Stock Out | 5 |
| 151 | Product Buy Price Histories [WIP] | 1 |
| 152 | Stock Transfers | 1 |
| 153-154 | TikTok Vouchers | 2 |

---

## 3. Endpoint reference

Legend: `:x` is a path variable. "Q:" lists query parameters. All endpoints need the `Authorization` header unless marked "(no auth)".

### 3.1 Customers (`[POS] customers`)

| # | Method | Path | Purpose |
|---|---|---|---|
| 1 | GET | `/locations/:location_id/customers` | List customers of a location. Q: `phone_number`, `page`, `item_per_page`, `created_after`, `created_before` (YYYY-MM-DD, after <= before) |
| 2 | GET | `/customers` | List customers across locations. Q: same as above plus `is_select_all_location`, `location_ids`, `exclude_location_ids` |
| 3 | POST | `/locations/:location_id/customers` | Create customer (returns 201) |
| 4 | PATCH | `/locations/:location_id/customers/:id` | Update customer (same body as create; the sample response shows 201) |
| 5 | GET | `/locations/:location_id/customers/:id` | Show customer |
| 6 | POST | `/locations/:location_id/customers/:customer_id/add_deposit` | Add deposit to a customer balance (204) |
| 7 | GET | `/customers/:customer_id/customer_deposits/balance` | Deposit balance. Per-location breakdown only if the brand has `customer_deposit_per_location` enabled (payment method deposit set to location level). Q: `location_ids`, `exclude_location_ids`, `is_select_all_location`, `page`, `item_per_page` |
| 8 | GET | `/customers/:customer_id/customer_deposits/deposit_history` | Deposit history (`data[]` with date, payment_method_id/name...). Same Q as #7 |
| 9 | GET | `/customer_point/:customer_id/history` | Loyalty point history. Q: `start_date`, `end_date` (YYYY-MM-DD), `page`, `item_per_page`, `last_id` (cursor) |
| 10 | POST | `/customer_point/:customer_id/adjust_point` | Add or deduct loyalty points (204) |
| 11 | PATCH | `/locations/:location_id/customers/:customer_id/archive` | Deactivate customer (204) |
| 12 | PATCH | `/locations/:location_id/customers/:customer_id/unarchive` | Activate customer (204) |
| 13 | PATCH | `/locations/:location_id/customers/:customer_id/customer_account_transactions/:customer_account_transaction_id/void_deposit` | Void a deposit transaction (204) |

Customer object: `id, name, phone_number, phone_number_country_code, address, province, city, country, postal_code, email, dob, gender (e.g. "unknown"), brand_id, status ("active"), location_ids[], owner_location_id, owner_location{id,name}, phone_number_country{key,value,country_flag,label}, balance ("0.0"), total_point, available_point, created_at, updated_at, created_by_id, last_updated_by_id`.

Create / update body:
```json
{ "customer": { "name": "", "phone_number": "", "phone_number_country_code": 62, "address": "", "city": "",
  "province": "", "country": "", "postal_code": "", "email": "", "gender": "unknown", "dob": null } }
```
The sample curl for create also sends `owner_location_id` (e.g. 2), though the schema block omits it.

Other bodies:
- #6 `{"customer": {"uuid": "<unique id>", "payment_method_id": 254, "notes": "", "amount": "139"}}`
- #10 `{"point": 100, "notes": "Bonus points for referral program"}`. Both fields are required. `point` is an integer: positive adds, negative deducts. `notes` is kept for the audit trail.
- #13 `{"void_reason": "string"}`

### 3.2 Customer Deposit Requests [WIP]

| # | Method | Path | Purpose |
|---|---|---|---|
| 14 | POST | `/locations/:location_id/customers/:customer_id/deposit_requests` | Create an **unpaid online deposit** and start a QRIS or virtual-account payment |
| 15 | GET | `/locations/:location_id/customers/:customer_id/deposit_requests/:uuid` | Get one deposit request (shows the `paid` state once the gateway confirms) |

#14 body: `{"amount": "", "notes": "", "payment_method": "qris | va | virtual_account", "payment_method_type": "<bank, e.g. bca for VA>", "table_session_id": 0}`.
Rule: if `table_session_id` matches a reservation with a stored deposit amount > 0, that stored amount is charged and `amount` is ignored. Otherwise `amount` must be > 0.
Response: `{uuid, amount, customer_id, payment_method, state, table_session_id, online_payment: {type, status, payment_method_type, amount, expired_at, paid_at, metadata: {qr_string | display_name, virtual_account_number, time_limit}}}`.
When paid, a `customer_deposit` webhook fires (see 3.23).

### 3.3 Customer Orders (`[POS] customer_orders`)

External Order sub-folder (orders pushed in from your own channel):

| # | Method | Path | Purpose |
|---|---|---|---|
| 16 | POST | `/customer_orders` | Create external order (201) |
| 17 | GET | `/customer_orders` | List external orders. Q: `location_id` (required), `per_page` (default 25), `last_id`, `start_date`, `end_date` (YYYY-MM-DD, max 7 days) |
| 18 | POST | `/customer_orders/:id/complete` | Complete an external order |

Other order endpoints:

| # | Method | Path | Purpose |
|---|---|---|---|
| 19 | GET | `/customer_orders/:id` | Get an order. Works for **external orders and integration orders** (GrabFood, GoFood, ShopeeFood) |
| 20 | PATCH | `/customer_orders/:id` | **[WIP]** Edit order items. Only ShopeeFood supported. Processed asynchronously; result arrives via the Integration Order webhook |
| 21 | POST | `/customer_orders/ready` | Mark order ready for pickup/delivery. Body `{"location_id": int, "customer_order_id": "string"}`. 200 or 400 |
| 22 | POST | `/customer_orders/:id/cancel` | Cancel an order (external, ShopeeFood, GoFood, GrabFood) |

#16 create body (key fields):
```json
{ "location_id": 0,                       // required
  "guest_fullname": "", "guest_contact_number": "", "guest_country_code": "62",
  "uuid": "<optional, must be unique, usable as your external id>",
  "sales_no": "<must be unique>",
  "payment_status": "paid | unpaid", "payment_amount": "10000.0",   // amount required when paid
  "adjustment_total": { "discount_fee": "", "surcharge_fee": "", "notes": "" },  // discount and surcharge are mutually exclusive
  "products": [ {                          // required
    "id": 0, "name": "", "qty": 0, "price": "", "remarks": "", "image_url": "",
    "sub_brand_id": 0, "sub_brand_name": "", "product_category_id": 0, "product_category_name": "",
    "adjustment": { "line_amount": "-1000.0", "description": "" },    // added to the item's price, can be negative
    "option_sets": [ { "id": 0, "option_set_name": "", "option_set_options": [
        { "id": 0, "product_id": 0, "product_name": "", "quantity": "", "option_set_quantity": "", "price": "" } ] } ] } ] }
```
The description spells the field `payments_status`, while the example body uses `payment_status`. Use the example's spelling and verify.
Order response includes: `id, uuid, type, created_at, expired_at, paid_at, sub_total, tax_amount, service_charge, service_charge_after_tax, online_platform_fee, total_amount_before_rounding, total_amount ...`.

#22 cancel body: `{"cancel_code": "<string|int>", "cancelled_note": "<string>"}`. `cancel_code` is required only for ShopeeFood, GoFood and GrabFood. `cancelled_note` is required only for GoFood when the code is `OTHERS`.
- ShopeeFood codes: 10017 ITEMS_UNAVAILABLE, 10019 RESTAURANT_IS_CLOSED, 10052 RESTAURANT_WAS_BUSY, 10173 STORE_IS_CLOSING_SOON
- GoFood codes: HIGH_DEMAND, RESTAURANT_CLOSED, ITEMS_OUT_OF_STOCK, OTHERS
- GrabFood codes: 1001 items unavailable, 1002 too many orders, 1003 shop closed, 1004 shop closing soon
- GoFood and GrabFood orders can only be cancelled while still in progress.

#20 body: `{"order_items": [{"customer_order_detail_id": 0, "status": "updated | deleted | no_change", "qty": 0}]}`. You must send **all** items, using `no_change` for untouched ones.

### 3.4 Customer Preorders

| # | Method | Path | Purpose |
|---|---|---|---|
| 23 | GET | `/preorders` | List preorders (cursor paginated) |
| 24 | GET | `/preorders/:id` | Preorder detail. Q: `location_id` (required). The source shows a literal example id, `25421`. |

#23 Q: `location_id` (required), `production_location_id`, `order_status` (ready, preparing, delivered, completed, voided), `payment_status` (unpaid, paid), `fulfillment_start_date`/`fulfillment_end_date`, `production_start_date`/`production_end_date`, `created_at`, `completed_at`, `payment_start_date`/`payment_end_date` (all `dd/mm/yyyy`), `is_from_web` (returns sales no when truthy), `keyword`, `delivery_type` (non_delivery, grab_express, store_courier, lala_move), `last_id`, `item_per_page` (default 25, max 1000).
Response: `{customer_preorders: [{id, status, order_number, customer_name, purchase_date, fulfillment_date, fulfillment_data: {method, location_from_id, location_from_name}, production...}]}`.

### 3.5 Procurement: Deliveries

| # | Method | Path | Purpose |
|---|---|---|---|
| 25 | GET | `/deliveries` | List delivery transactions |
| 26 | GET | `/deliveries/:id` | Show delivery. Q: `group_by` (product, category) |
| 27 | POST | `/deliveries` | Create delivery |
| 28 | PATCH | `/deliveries/:id/receive` | Receive a delivery (204) |
| 29 | POST | `/deliveries/upload_url` | Get a presigned S3 upload URL for attachments |

#25 Q: `location_to_ids` / `location_from_ids` (**at least one required**, comma lists), `keyword`, `status` (sent, delivered, incomplete), `page`, `item_per_page`, `start_date`, `end_date` (dd/mm/yyyy), `exclude_location_from_ids`, `exclude_location_to_ids`, `exclude_fully_returned_deliveries`, `exclude_ids`, `vendor_from_ids`, `exclude_vendor_from_ids`, `fulfillment_location_id`, `location_from_no_permission`, `include_delivery_fulfillment`.

Flow: an internal (location to location) delivery is created as `sent`. Receiving moves it to `delivered` (all received) or `incomplete` (partial).

#27 body (`delivery_transaction`):
- Required: `location_to_id`, `location_to_type` (Location | Customer), `location_from_id`, `location_from_type` (Location | Vendor), `delivery_transaction_lines_attributes[]`.
- Per line: `order_transaction_id` and `order_transaction_line_id` (required), `delivered_qty` and `received_quantity` (decimal strings; **must be equal when the source is a Vendor**, since partial delivery is not allowed for vendor deliveries), optional `expiry_details[{expiry_date, quantity}]` and `delivery_storage_sections_attributes[{storage_section_id, mapping_type, quantity}]`.
- Conditional: `pic_id` and `acceptance_proofs` are required when the source is a Vendor. `delivery_proofs` is required for Location to Location.
- Optional: `fulfillment_location_id`, `received_date` (internal only, dd/mm/yyyy), `delivery_date`, `notes`, `delivery_acceptance_notes_attributes`, `delivery_packings_attributes`.

#28 body: `{"delivery_transaction": {"id", "pic_id", "acceptance_proofs": [{"name","url"}], "delivery_acceptance_notes_attributes": [{"note_type","message"}], "delivery_transaction_lines_attributes": [{"id","received_quantity","expiry_details":[],"delivery_storage_sections_attributes":[]}], "received_date"}}`. `pic_id` is required when delivering to a Location (not auto-close). `acceptance_proofs` is required when from a Vendor.

#29 body: `{"presigned_url": {"filename", "content_type", "content_length"}}`. Allowed content types include image/jpeg, image/png, image/svg+xml, video/mp4 and other video types, application/pdf, text/csv, Excel formats. Response: `{upload_url, file_url, fields: {key, policy, x-amz-*...}}`. Upload to S3 with the `fields`, then use `file_url` as the proof URL. The same upload-URL pattern exists for delivery returns (#33), products (#74) and wastes (#145).

### 3.6 Procurement: Delivery Returns

| # | Method | Path | Purpose |
|---|---|---|---|
| 30 | GET | `/delivery_returns` | List. Q: `keyword`, `start_date`, `end_date`, `page`, `item_per_page`, `status` (pending, processing, closed, void), `payment_status`, `exclude_order_ids`, `location_to_ids`, `location_from_ids`, `exclude_location_to_ids`, `exclude_location_from_ids`, `vendor_to_ids`, `exclude_vendor_to_ids` |
| 31 | POST | `/delivery_returns` | Create a delivery return. **The source body is an empty schema placeholder, so the fields are undocumented.** Response matches #32 |
| 32 | GET | `/delivery_returns/:id` | Detail |
| 33 | POST | `/delivery_returns/upload_url` | Presigned upload URL (same as #29) |
| 34 | PATCH | `/delivery_returns/:id/confirm_waste` | Confirm return lines as waste |
| 35 | PATCH | `/delivery_returns/:id/confirm_return` | Confirm return |
| 36 | PATCH | `/delivery_returns/:id/reject` | Reject return |

#34 body: `{"confirm_waste": {"notes", "attachments": [{"name","url","from_camera","skip_validation"}], "lines": [{"delivery_return_line_id", "waste_reason_id"}]}}`. Get `waste_reason_id` from `GET /wastes/reason_list` (#140).
Return object: `id, pic_id, return_date, return_no, location_from_type/id, location_to_type/id, status, brand_id, return_proofs[{url,name}], ...`.

### 3.7 Delivery Product Layout

| # | Method | Path | Purpose |
|---|---|---|---|
| 37 | GET | `/locations/:location_id/delivery_product_layouts` | Get menu layout for delivery platforms. Q: `menu_type` (go_food, grab_food), `sub_brand_ids` |
| 38 | PUT | `/locations/:location_id/delivery_product_layouts` | Update layout (201) |

#38 body: `{"delivery_product_layout": {"location_id", "layout_type", "sub_brand_id", "payload": {"product_categories": [{"id", "sequence", "products": [{"id", "sequence"}]}]}}}`.
#37 response: `sub_brands[] -> product_categories[] -> products[]`, plus `popular_menu`.

### 3.8 Food Integrations

| # | Method | Path | Purpose |
|---|---|---|---|
| 39 | POST | `/food_integrations/sync_menus` | Push menus to the delivery platform (204) |
| 40 | POST | `/food_integrations/sync_promos` | Push promos to the platform (204) |

Body: `{"food_integration_type": "gofood | grabfood | official_shopee_food", "location_ids": [], "is_select_all_location": bool, "exclude_location_ids": []}`. `location_ids` is required when `is_select_all_location` is false. `exclude_location_ids` is ignored in that case. **Limited to once per 10 minutes per API key** because of third-party rate limits. (The #40 example body shows only a `type` key, so follow the description.)

### 3.9 Locations

| # | Method | Path | Purpose |
|---|---|---|---|
| 41 | GET | `/locations/:location_id` | Show location |
| 42 | GET | `/locations` | List. Q: `page`, `item_per_page`, `enable_online_delivery_flag` ("true" for online locations only), `is_franchise`, `food_integration_type` (grabfood, gofood; comma separated) |
| 43 | POST | `/locations` | Create location (201) |
| 44 | GET | `/locations/:location_id/store_statuses` | Which platforms a location supports (per sub brand) |
| 45 | PATCH | `/locations/:location_id/update_store_statuses` | Open or close online ordering and delivery platforms (204) |

Location object: `id, name, shipping_address, city, postal_code, province, country, contact_number, status, branch_type, central_kitchen_id, created_at, updated_at, deleted, brand_id ...`.

#43 body: `{"name", "initial", "branch_type": "outlet | central_kitchen", "shipping_address", "city", "province", "postal_code", "product_price_table_id", "central_kitchen_ids": [], "timezone", "contact_number", "contact_number_country_code", "public_contact_number", "public_contact_number_country_code", "longitude", "latitude", "gmap_address", "sub_brand_ids": [], "opening_hour": null}`.

#44 returns per sub brand: `brand_url, sub_brand_id, sub_brand_name, sub_brand_image_url, online_ordering_enabled, online_ordering_open, go_food_integrated, grab_food_integrated, shopee_food_integrated`. It does **not** return the live open/close state of GoFood/GrabFood/ShopeeFood, only whether the integration exists. The update endpoint is "fire and forget".

#45 body: `{"sub_brand_id", "online_ordering_open", "go_food_open", "grab_food_open", "grab_food_close_duration", "shopee_food_open", "shopee_food_close_duration"}`. `online_ordering_open` applies to all sub brands in the location. `*_close_duration` is required when the matching `*_open` is false (values such as `30m`, `1h`, `24h`).

### 3.10 Loyalties

| # | Method | Path | Purpose |
|---|---|---|---|
| 46 | GET | `/loyalties` | List loyalty programs. Q: `keyword`, `page`, `item_per_page` (default 25, max 100) |

Fields: `id, brand_id, name, transaction_value, point, is_allow_multiple, is_purchase_required, is_active, remark, metadata, ...`. For per-customer points see #9 and #10.

### 3.11 Option Sets (modifier groups)

| # | Method | Path | Purpose |
|---|---|---|---|
| 47 | GET | `/option_sets` | List. Q: `keyword`, `ids`, `exclude_ids` |
| 48 | POST | `/option_sets` | Create (201) |
| 49 | GET | `/option_sets/:id` | Show (200 or 403) |
| 50 | PUT | `/option_sets/:id` | Update (200 or 403) |
| 51 | DELETE | `/option_sets/:id` | Delete (204, 403 or 422) |

Body: `{"option_set": {"name", "brand_id", "rule_minimum", "rule_maximum", "rule_show_option_prefix", "rule_cost_included_in_parent", "option_set_options_attributes": [{"product_id", "price", "quantity", "sequence"}]}}`. On update, send `id` per option and `_destroy: true` to remove one.
Attach to products via #67.

### 3.12 Procurement: Orders

| # | Method | Path | Purpose |
|---|---|---|---|
| 52 | GET | `/orders` | List order transactions |
| 53 | POST | `/orders` | Create order |
| 54 | GET | `/orders/:id` | Show. Q: `group_by` (product, category) |
| 55 | PATCH | `/orders/{id}` | Update |
| 56 | PATCH | `/orders/{id}/approve` | pending to processing (204) |
| 57 | PATCH | `/orders/{id}/void` | pending to void. Body `{"order_transaction": {"void_notes"}}` (204) |
| 58 | PATCH | `/orders/{id}/close` | processing to closed. Body `{"order_transaction": {"id", "closed_notes"}}` (`closed_notes` required) |

#52 Q: `location_to_ids` / `location_from_ids` (**at least one required**), `keyword`, `status` (pending, processing, closed, void), `payment_status`, `page`, `item_per_page`, `start_date`, `end_date`, `created_at_start_date`, `created_at_end_date`, `request_delivery_start_date`, `request_delivery_end_date` (all dd/mm/yyyy), `exclude_location_from_ids`, `can_create_delivery`, `exclude_order_ids`, `vendor_to_ids`, `exclude_vendor_to_ids`, `exclude_order_fulfillment`, `fulfillment_location_id`.

#53 body (`order_transaction`):
- Required: `location_from_id` + `location_from_type` (Location | Customer), `location_to_id` + `location_to_type` (Location | Vendor), `order_transaction_lines_attributes[]`.
- Optional: `status` (default `pending`), `payment_status` (manual only if the brand has not enabled Procurement Payment), `order_date`, `user_from_id` (PIC), `shipping_fee`, `notes`, `void_notes` (only when status is void), `total_tax`, `total_amount`, `request_delivery_date`, `fulfillment_location_id` and `parent_order_transaction_id` (only when creating a fulfillment from an existing order), `order_attachments` (S3 URLs only, contact admin), `applied_promos` (only if procurement promotions are enabled).
- Line: `product_id`, `product_unit_id`, `product_buy_price`, `total_amount`, `product_qty`, `tax_id/tax_name/tax_rate`, `discount` (percent like `"15%"` or a decimal; only for orders from Franchise/Customer or to Vendor). Internal procurement from a non-franchise outlet to a central kitchen cannot use a custom buy price or total.

Editing rules (#55): when **pending**, nearly everything is editable except the destination. When **approved/processing**, only shipping fee, request delivery date, attachments and notes. When **closed**, only shipping fee, attachments and notes.
Documentation quirks: paths use `{id}` instead of `:id`. #57 and #58 list the headers (`Content-Type, Accept, Brand-uuid, Authorization, X-Locale`) as query params, but they are headers.

### 3.13 Products (`[POS] products`)

| # | Method | Path | Purpose |
|---|---|---|---|
| 59 | GET | `/products/:product_id/recipes/:recipe_id` | Show recipe. Q: `location_id` (recipes can have per-location visibility). Get `recipe.id` from List/Show Product |
| 60 | GET | `/products` | List. Q: `location_id` (required), `keyword`, `item_per_page`, `page`, `status` (activated, deactivated), `include_variance` |
| 61 | POST | `/products` | Create product (201) |
| 62 | GET | `/products/:id` | Show |
| 63 | PATCH | `/products/:id` | Update (200, 400, 422) |
| 64 | DELETE | `/products/:id` | Delete (204) |
| 65 | PATCH | `/products/:id/deactivate` | Deactivate (204) |
| 66 | PATCH | `/products/:id/reactivate` | Reactivate (204 or 400) |
| 67 | PATCH | `/products/:id/update_option_sets` | Attach, reorder or remove option sets |
| 68 | PATCH | `/locations/:location_id/products/:product_id/mark_available_stock` | Set stock availability for one product at one location (204) |
| 69 | PATCH | `/products/:product_id/bulk_location_mark_available_stock` | One product across many locations (204) |
| 70 | PATCH | `/locations/:location_id/products/bulk_mark_available_stock` | Many products at one location (204) |
| 71 | GET | `/locations/:location_id/products/:product_id/stock_availability` | Read availability: `{stock_availability: {pos, grab_food, go_food, shopee_food}}` |
| 72 | GET | `/locations/:location_id/products` | Products with per-channel availability |
| 73 | POST | `/products` (as documented) | "Get Products Last Price". See quirks |
| 74 | POST | `/products/upload_url` | Presigned image upload URL |

Product fields: `id, name, sku, upc, description, internal_price, sell_price, status, modifier, no_stock, internal_distribution_type, external_vendor_type, internal_produce_type, ...`.

#61/#63 body (`product`), main fields:
- Identity and price: `name` (unique), `sku` (unique), `upc`, `description`, `sell_price` (`"15000.0"`), `sell_tax_setting` (price_exclude_tax | price_include_tax), `tax_id`, `internal_price`, `image_url`, `allow_custom_sell_price`.
- Classification and units: `product_category_id`, `print_category_id`, `modifier` (marks as a modifier product), `no_stock` (marks as a service product), `product_unit_id`, `sell_unit_id`, `back_office_unit_id`, `central_kitchen_back_office_unit_id`, `outlet_back_office_unit_id`, `par_quantity`, `par_unit_id`, `product_group_ids`.
- Type flags: `internal_distribution_type`, `external_vendor_type`, `internal_produce_type`.
- Location scope: `is_select_all_location`, `assigned_location_ids`, `exclude_location_ids`, `is_select_all_location_group`, `location_group_ids`, `exclude_location_group_ids`, `owner_location_id`, `location_type`.
- Channel flags: `sell_to_pos`, `sell_to_dine_in`, `sell_to_grab_food`, `sell_to_go_food`, `sell_to_shopee_food`, `sell_to_online_ordering`, `sell_to_procurement_from_customer`, `sell_to_customer_type`, `order_price_editing_by_franchisor`.
- Nested: `product_setting_locations_attributes`, `product_unit_conversions_attributes`, `product_price_per_order_types_attributes`, and others.

Other bodies:
- #67 `{"product": {"product_option_sets_attributes": [{"id", "product_id", "option_set_id", "sequence", "_destroy"}]}}`. `id` is needed only to update or delete, and null to add.
- #68, #69, #70 availability flags: `{"grab_food": bool, "go_food": bool, "shopee_food": bool}`. #69 adds `is_select_all_location`, `location_ids`, `exclude_location_ids`. #70 adds `product_ids[]`.
- #72 Q: `grab_food_available`, `go_food_available`, `shopee_food_available`, `online_ordering_available`, `pos_available` (true/false filters), `item_per_page` (default 25, max 1000), `last_id` (cursor).
- #73 body: `{"location_id", "products": [{"id", "product_unit_id"}]}`. Response `{data: [{id, price}]}`.
- A product's availability change fires the `stock_availability` webhook (3.23).

### 3.14 Product Categories

| # | Method | Path | Purpose |
|---|---|---|---|
| 75 | GET | `/product_categories` | List. Q: `has_product`, `location_id`, `keyword`, `exclude_ids`, `status` (activated, deactivated), `type` (print_category, product_category, all) |
| 76 | POST | `/product_categories` | Create (201 or 422) |
| 77 | GET | `/product_categories/:id` | Show |
| 78 | PATCH | `/product_categories/:id` | Update |
| 79 | DELETE | `/product_categories/:id` | Delete (204) |
| 80 | PATCH | `/product_categories/:id/deactivate` | Deactivate (204) |
| 81 | PATCH | `/product_categories/:id/reactivate` | Reactivate (204) |

Body: `{"product_category": {"name", "status", "is_print_category", "pos_product_layout", ...}}`. The example body lists server-managed fields too (`id, brand_id, created_at...`), and you normally only need the writable ones.

### 3.15 Product Units

| # | Method | Path | Purpose |
|---|---|---|---|
| 82 | GET | `/product_units` | List. Q: `keyword`, `product_id`, `ids`, `exclude_ids`, `status`, `order_by_sequence`, `location_type` (Location, Customer), `location_to_id`, `location_to_type` (Location, Vendor), `page`, `item_per_page` |
| 83 | POST | `/product_units` | Create. Body `{"product_unit": {"name"}}` (201) |
| 84 | GET | `/product_units/:id` | Show |
| 85 | PATCH | `/product_units/:id` | Update (200 or 400) |
| 86 | DELETE | `/product_units/:id` | Delete (204) |

### 3.16 Promos

| # | Method | Path | Purpose |
|---|---|---|---|
| 87 | POST | `/promos/:id/promo_codes` | Generate promo codes |
| 88 | GET | `/promos/:id/promo_codes` | List codes. Q: `keyword`, `page`, `item_per_page`, `last_id`, `total_items` |
| 89 | PATCH | `/promos/:id/promo_codes/:promo_code_id/deactivate` | Deactivate a code (204) |
| 90 | GET | `/promos` | List promos. Q: `channel` (grabfood, gofood), `is_select_all_locations`, `exclude_location_ids`, `location_ids`, `ids` |
| 91 | POST | `/promos` | Create promo (201) |
| 92 | PATCH | `/promos/:id` | Update promo |
| 93 | GET | `/promos/:id` | Show promo |
| 94 | PATCH | `/promos/deactivate` | Bulk deactivate. Body `{"promo_ids": [..]}` (204) |
| 95 | PATCH | `/promos/:id/deactivate` | Deactivate (204) |
| 96 | PATCH | `/promos/:id/activate` | Activate (204) |
| 97 | GET | `/promos/:id/integration_locations` | Sync status per location (`is_integrated`, `food_delivery_integrations[{partner_outlet_id, synced_at, status, last_sync, reason, sub_brand_*}]`) |
| 98 | POST | `/promos/:id/retry_sync` | Retry the platform sync (200 or 400) |

#87 body: `{"source": "random | array", "number_of_generated_code", "maximum_usage", "promo_codes": [{"code", "maximum_usage"}]}`. With `random`, send `number_of_generated_code` and `maximum_usage`. With `array`, send `promo_codes`, **max 100 per request**. Codes: no spaces, unique among active codes, max 50 chars. If the promo allows single use, usage is forced to 1. Response: `{generated_ids, success_count, generate_count, errors}`.

#91 / #92 body (`promo`): `name, goal, channel, start_date, end_date, subdize_promo_subject_mdr` (spelled that way in the source), location scope (`is_select_all_location, location_ids, exclude_location_ids`, plus the `location_group` equivalents), `owner_location_id`, `promo_reward_attributes {template, discount_is_percentage, discount_amount, discount_maximum, get_product_ids, reward_products}` and a `promo_rule` (`total_min`, `product_ids`, `product_category_ids`, `target_user`, ...).
`promo_reward.template` values: `discount_percentage`, `discount`, `get_product`, `delivery`.
Channel rules:
- **POS**: only percentage (`discount_percentage`, `discount_is_percentage: true`, `discount_amount` in percent, optional `discount_maximum`) and fixed amount (`discount`, `discount_is_percentage: false`) promos can be created via the API. Targets: order level (`reward_products` empty, applied to the subtotal), product level (`reward_products` with `product_id`, null `category_id`), or product-category level. Fixed discounts are capped at 0. A POS promo can be updated only while not active or completed.
- **GoFood**: SKU/item-level only (`product_ids` or `product_category_ids` required). Specific hours make it a flash sale of 1 to 6 hours. Renaming a product or category invalidates the promo. No overlapping promos on the same product.
- **GrabFood**: order-level, item-level, delivery-fee discount, free item (bundle offers are not supported). Order-level fixed discounts need `promo_rule.total_min` >= 2000 and `target_user` set to new users only. Delivery-fee promos are fixed amount only, with a minimum basket of at least 2x the discount. Free-item promos use template `get_product` with exactly one product in `get_product_ids`, and a minimum basket of at least 2x the item price.
- GrabFood and GoFood promos can only be updated **before the start date**. An active promo cannot be edited.

### 3.17 Reports (`[POS] reports`)

All are GET under `/report/...`, paginated, with `dd/mm/yyyy` dates.

| # | Path | Purpose / key params |
|---|---|---|
| 99 | `/report/inventory_movements` | Stock movement ledger. `resource_type` (DailySale, DeliveryTransaction, DisassembleTransaction, Production, ReturnTransaction, SalesReturn, SaleTransaction...), `location_id`, `location_group_id`, `product_ids`, `category_ids`, `export_mode` (separated, combined), `separate_export_per_location_group` |
| 100 | `/report/usage_variances` | Beginning/end stock, receiving, production, distribution, sales, waste, adjustments. Same filters as #99 plus `view_by` (value, qty) |
| 101 | `/report/product_stocks` | Stock per product and location (`stock, available_qty, value, avg_per_unit, pending_qty, in_transit...`). `item_per_page` max 100; `location_ids`, `product_ids`, `exclude_product_ids`, `category_ids`, `exclude_category_ids`, `is_select_all_*`, `show_incoming_values`, `show_in_transit_values`, `show_pending_values` (default true), `show_available_qty_values` (default false), `sort_by` (product, category, product_category) |
| 102 | `/report/sales_payment_methods` | Sales by payment method. `group_by` (location, payment_method, location_per_day, date), `location_ids`, `location_group_ids`, `daily_sale_id`. Shape varies by `group_by` |
| 103 | `/report/sales_by_product` | Per-product qty, refunds, gross/net, discount, cost, gross profit. `sort_by` (sales_amount, qty, name), `product_ids`, `product_group_ids`, `include_unsold_product`, location and group filters |
| 104 | `/report/sales_by_category_group` | Same metrics per product group |
| 105 | `/report/sales_by_category` | Same metrics per product category |
| 106 | `/report/sales_by_category` | "Sales By Product Daily". **Same path as #105.** See quirks |
| 107 | `/report/money_movement_balances` | **[WIP]** Running balances. `source` (pos, non_pos; default pos), location filters |
| 108 | `/report/money_movements` | **[WIP]** Cash in/out. `movement_types` (money_in, money_out, buy_product), `sources` (pos, backoffice), `category_group_ids`, `category_ids` and their `exclude_` variants |

Report responses use `{ "reports": [...], "paging": {...} }`. Sales report row (#103-105): `id, name, qty, refund_qty, qty_percentage, gross_sales_amount, refund_amount, discount, surcharge, net_amount, sale_percentage, cost, gross_profit, gross_profit_percentage...`.

### 3.18 Reservations: Table Sessions

| # | Method | Path | Purpose |
|---|---|---|---|
| 114 | POST | `/locations/:location_id/table_sessions` | Create a reservation, walk-in or waiting-list session |
| 115 | GET | `/locations/:location_id/table_sessions` | List sessions |
| 116 | PUT | `/locations/:location_id/table_sessions/:id` | Update a session |

#114 body (nested in `table_session`):
- Required: `location_id`, `start_time` (end time is computed from the location's reservation config), `number_of_guest`, `customer_phone_number` and `customer_phone_country_code` (the customer is found or created by phone when `customer_id` is absent).
- Optional: `time_session_id`, `table_names[]` (validated for existence and availability; errors if already booked), `session_type` (reservation, walk-in, waiting_list), `state`, `occassion` (spelled that way in the source), `notes`, `requires_babychair`, `requires_accessibility`, `smoking_preference`, guest breakdown (`number_of_male/female/senior/adult/youth/child_guests`), `customer_id`, `customer_name`, `customer_email`, `customer_dob`, `customer_food_alergy` (spelled that way in the source), `customer_category_id`, `customer_notes`, **[WIP]** `deposit_amount` (required if `table_session_setting.deposit_required` is true).
Session states: waiting, confirmed, arrived, seated, completed, cancelled, on_hold.

#115 Q: `table_id`, `customer_id`, `statuses` (comma list), `session_types` (reservation, walk_in, waiting_list), `start_time`, `end_time`, `keyword` (customer name or phone), `view_per_timeslot` (default false; splits multi-slot sessions), `with_pagination` (default false), `last_cursor`, `item_per_page`.

Reservation Orders **[WIP]** (pre-ordered food attached to a table session):

| # | Method | Path | Purpose |
|---|---|---|---|
| 109 | GET | `/locations/:location_id/reservation_orders` | Draft reservation orders for a location, earliest reservation first (released and cancelled are omitted) |
| 110 | GET | `/locations/:location_id/table_sessions/:table_session_id/reservation_order` | The order attached to one session |
| 111 | POST | same path as #110 | Create a draft order. The session must be `confirmed` or `arrived`, and only one active order is allowed per session |
| 112 | PATCH | same path as #110 | **Replaces every product line** of the draft order |
| 113 | PATCH | `.../reservation_order/state` | Change state. Currently only `draft` to `cancelled` is allowed. Other transitions follow the table session and POS actions |

#111/#112 body: `{"reservation_order": {"products": [{"product_id", "quantity", "price", "remarks", "option_sets": [{"id", "option_set_name", "option_set_options": [{"id", "price", "product_id", "product_name", "quantity"}]}]}]}}`. Each option's price is added to the product price to form the line amount.
These carry an explicit `Authorization: {api_key}` header in the source.

### 3.19 Sales

| # | Method | Path | Purpose |
|---|---|---|---|
| 117 | GET | `/sale_detail_transactions` | Line-item sales (product-level rows). Q: `page`, `item_per_page`, `is_select_all_location`, `location_ids`, `exclude_location_ids`, `start_date`, `end_date` (YYYY-MM-DD, max 7 days). Rows include `location_name, sales_no, sales_time_utc, sales_time_location, cashier_name, customer_name, product_name, product_category_name, product_price...`. 401 on bad auth |
| 118 | GET | `/sale_transactions` | List sales. Q: `start_date`, `end_date` (YYYY-MM-DD, max 7 days), `page`, `item_per_page` (default 25, max 1000), `location_id`, `payment_method_ids`, `status` (ok, void), `customer_id` |
| 119 | GET | `/sale_transactions/:id` | Sale detail |
| 120 | GET | `/sale_transactions/summaries` | Cursor-paginated sales with optional payments and details. Q: `location_id` (required), `sub_brand_id`, `start_date`, `end_date`, `show_payments`, `show_sale_details`, `last_id`, `item_per_page` (max 1000) |
| 121 | GET | `/sale_transactions/summary` | Aggregate totals. Q: `location_id` (required), `sub_brand_id`, `start_date`, `end_date` (max 14 days). Returns `{location_id, total_gross_sales, total_gross_refund, total_net_sales, sales_count}` (`net_sales` is already net of refunds) |
| 122 | PATCH | `/sale_transactions/:id/void` | Void a sale. Body `{"void_reason": ""}`. Returns `{id, void_reason, void_date}` |

Sale transaction fields (#118/#119): `id, location_id, location_name, sub_brands[], sales_no, receipt_no, sales_time/sales_start/sales_end (ISO), cashier_employee_fullname, customer_name, status (ok|void), customer_order_id, order_type_id/name, gross_sales, discount_fee, surcharge_fee, net_sales, service_charge_fee, tax_fee, online_platform_fee, total_processing_fee, rounding, total_sales, void_reason, void_date, food_delivery_order{platform_order_id, platform_display_id}, payments[], sale_detail_transactions[], total_gross_refund, total_refund, sales_return[], applied_promos[], total_internal_subsidize, total_integration_subsidize, total_subsidize`. `payments` and `sale_detail_transactions` are null unless `show_payments` / `show_sale_details` is true.

### 3.20 Procurement: Stock Adjustments

| # | Method | Path | Purpose |
|---|---|---|---|
| 123 | GET | `/stock_adjustments` | List. Q: `location_id` (required), `keyword`, `sort_key` (stock_no, stock_date), `sort_order` (asc, desc), `page`, `item_per_page`, `start_date`, `end_date` |
| 124 | GET | `/stock_adjustments/:id` | Show (includes `can_edit`, `can_destroy`, lines) |
| 125 | POST | `/stock_adjustments` | Create |
| 126 | PATCH | `/stock_adjustments/{id}` | Update |
| 127 | DELETE | `/stock_adjustments/{id}` | Delete |

Body: `{"stock_adjustment": {"location_id", "storage_section_id", "stock_date": "dd/mm/yyyy", "start_of_day", "stock_time": "HH:MM", "notes", "inventory_order_default", "adjustment_proofs": [{"name","url","from_camera","skip_validation"}], "stock_adjustment_lines_attributes": [{"id (update)", "product_id", "product_unit_id", "actual_quantity", "adjustment_proofs", "_destroy"}]}}`. `start_of_day` is true only for the start-of-day adjustment. The source notes `stock_time` can only be used in specific cases.

### 3.21 Sub Brands

| # | Method | Path | Purpose |
|---|---|---|---|
| 128 | GET | `/sub_brands` | List. Q: `keyword`, `page`, `item_per_page`, `location_ids`, `is_select_all_location`, `exclude_location_ids`. Returns `id, name, image_url, location_type, brand, locations[], exclude_locations[], product_categories[]` |

### 3.22 Procurement: Vendors

| # | Method | Path | Purpose |
|---|---|---|---|
| 136 | GET | `/vendors/:id` | Show vendor |
| 137 | GET | `/vendors` | List. Q: `keyword`, `status`, `page`, `item_per_page`, `location_ids` |
| 138 | GET | `/vendors/:id/vendor_products` | Products a vendor supplies. Q: `product_keyword`, `page`, `item_per_page`. Includes `sell_price`, `lock_price`, `ordering` |

### 3.23 Webhooks (Runchise calls **your** endpoint)

These are payload specs, not callable endpoints. In the source they are shown as `POST {{your-webhook-endpoint}}` with no auth, and the docs refer to "subscribing" to a webhook without saying where (ask Runchise how to register your URL). Delivery format:

```json
{ "data": { ... }, "time": "2023-07-21T05:01:32.327Z", "type": "<event family>", "event": "<event name>" }
```

| # | Family (`type`) | Events |
|---|---|---|
| 129 | `external_order` | `cancelled` (data: `{id, uuid}`) |
| 130 | Food integration order | GrabFood: `in_progress, ready, driver_otw_pickup, edited_{n}, driver_arrived, collected, completed, cancelled`. GoFood: `in_progress, ready, driver_otw_pickup, driver_arrived, completed, cancelled`. ShopeeFood: `in_progress, ready, completed, cancelled`. Data includes `id, outlet_id, merchant_id, restaurant_name, customer_name/phone, driver_name/phone, order_status, order_type, ordered_platform, platform_order_id, platform_display_id, items_count, order_items[]...` |
| 131 | Sale transaction | `created`, `void`, `refund_{n}`, `refund_void_{n}` (n counts partial refunds or void refunds) |
| 132 | Transactions: `order_transaction`, `delivery_transaction`, `production` | Order: create, update. Delivery: create, update, delete. Production: create, void, delete |
| 133 | Product | `create`, `update`, `delete` |
| 134 | `stock_availability` | `updated`. Data: `{sku, name, product_id, location_id, available_stock_flag: {pos, kiosk, go_food, grab_food, food_panda, procurement, shopee_food, online_ordering}}` |
| 135 | `customer_deposit` **[WIP]** | `paid`. Fires when a deposit request is paid, after the customer balance is credited (it also confirms a linked reservation that was `awaiting_deposit`) |

#135 security and retry: headers `GULA-SIGNATURE` (HMAC-SHA256 hex digest of the raw JSON body, **keyed with the brand API key**) and `x-signature` (same value). Verify the signature on receipt. Return any 2xx; any other status is retried. Body: `{type: "customer_deposit", event: "paid", time, data: {uuid, amount, customer_id, payment_method (qris|virtual_account), state: "paid", reservation_id (or null), online_payment: {type, status, payment_method_type, amount, expired_at, paid_at, metadata}}}`.
The source documents a signature only for the deposit webhook. It does not describe signing for the other webhook families.

### 3.24 Procurement: Wastes

| # | Method | Path | Purpose |
|---|---|---|---|
| 139 | GET | `/wastes` | List. Q: `location_id` (required), `keyword`, `page`, `item_per_page`, `start_date`, `end_date`, `waste_reason_ids` |
| 140 | GET | `/wastes/reason_list` | Waste reasons `{reasons: [{id, name, name_id}]}` |
| 141 | GET | `/wastes/:id` | Show (`can_edit`, `can_void`, lines) |
| 142 | POST | `/wastes` | Create (201) |
| 143 | PATCH | `/wastes/:id` | Update (200) |
| 144 | PATCH | `/wastes/:id/void` | Void. Body `{"void_notes": ""}` (204) |
| 145 | POST | `/wastes/upload_url` | Presigned attachment URL |

Body: `{"waste": {"waste_date": "dd/mm/yyyy", "location_id", "storage_section_id" (0 if the brand has no storage sections), "pic_id", "attachments": [], "waste_lines_attributes": [{"product_id", "product_unit_id", "waste_reason_id", "quantity"}]}}`. On update, `id` and `waste_lines_attributes` are required. `pic_id` is the person in charge, not necessarily the creator.

### 3.25 Procurement: Stock In / Stock Out

| # | Method | Path | Purpose |
|---|---|---|---|
| 146 | GET | `/stock_in_or_outs` | List. Q: `location_id` (required), `keyword`, `page`, `item_per_page`, `start_date`, `end_date`, `status` (activated, void), `stock_type` (stock_in, stock_out, stock_transfer) |
| 147 | GET | `/stock_in_or_outs/:id` | Show |
| 148 | POST | `/stock_in_or_outs` | Create |
| 149 | PATCH | `/stock_in_or_outs/:id` | Update (`id`, `notes` required) |
| 150 | PATCH | `/stock_in_or_outs/:id/void` | Void. Body `{"void_notes": ""}` (204) |

#148 body: `{"stock_in_or_out": {"stock_date", "location_id", "notes" (required), "stock_type": "stock_in | stock_out", "storage_section_id" (0 if none), "stock_in_or_out_lines_attributes": [{"product_id", "product_unit_id", "quantity", "cost_per_unit"}]}}`.

### 3.26 Product Buy Price Histories **[WIP]**

| # | Method | Path | Purpose |
|---|---|---|---|
| 151 | GET | `/products/buy_price_histories` | Buy price history. Q: `location_id`, `product_id`, `start_date`, `end_date` (dd/mm/yyyy). Returns `{buy_price_histories: [{product_id, location_id, product{...}, ...}]}` |

### 3.27 Stock Transfers

| # | Method | Path | Purpose |
|---|---|---|---|
| 152 | GET | `/stock_transfers/:id` | Show a stock transfer (`location_from`, `location_to`, `stock_type`, `has_costing`, `show_cost`...). The `stock_type` filter on `GET /stock_in_or_outs` (#146) also accepts `stock_transfer` |

### 3.28 TikTok Vouchers

| # | Method | Path | Purpose |
|---|---|---|---|
| 153 | POST | `/tiktok/vouchers/query` | Look up a TikTok voucher at a location |
| 154 | POST | `/tiktok/vouchers/redeem` | Redeem one or more vouchers for a TikTok shop order |

#153 body: `{"query": "<10-digit code, or Base64 string from QR scan e.g. TT-...>", "location_id": "<id>"}`. Both are required. Response is a `promo` object. Use `voucher_detail.pay_amount` for what the customer actually paid (price can vary with platform or merchant subsidy: `platform_discount_amount`, `merchant_discount_amount`). To apply, read `promo -> promo_rewards -> get_reward_products` (e.g. `[{"product_id": 2766, "product_name": "...", "sku": "...", "quantity": "1"}]` means that product can be redeemed).

#154 body:
```json
{ "code_list": ["7000015056"], "location_id": "318", "shop_order_id": "<voucher_detail.shop_order_id>",
  "voucher_id": "<voucher_detail.product_id>", "sales_no": "", "voucher_selling_price": 1, "normal_price": 17325,
  "discount": 17324, "products": [ { "id": 2766, "name": "American Marshmallow Milk", "quantity": 1 } ] }
```
Required: `code_list`, `location_id`, `shop_order_id`, `voucher_id`. The price fields (`voucher_selling_price` from `sale_amount`, `normal_price` from `crossed_amount`, `discount`, `products`) are used only for TikTok Go redemption reporting. Several codes can be redeemed together only if the promo has a minimum purchase quantity. Response 200 `{data: {redeem_id}}`, or 422 `{message}`.

---

## 4. Integration notes

**Typical flows**
1. Bootstrap: `GET /locations`, `GET /sub_brands`, `GET /product_categories`, `GET /products?location_id=`, `GET /option_sets`.
2. Online or external ordering: `POST /customer_orders` (use a unique `uuid` and `sales_no`), then `POST /customer_orders/:id/complete`, `.../ready` or `.../cancel`. Subscribe to the `external_order` and food-integration webhooks.
3. Sales reporting or sync: poll `GET /sale_transactions/summaries` with `last_id` cursor, or use the `sale_transactions` webhook. Windows are limited to 7 days.
4. Menu sync to delivery apps: update products, then `PATCH .../mark_available_stock` and `POST /food_integrations/sync_menus` (max once per 10 minutes).
5. Procurement: `POST /orders`, `PATCH /orders/{id}/approve`, `POST /deliveries`, `PATCH /deliveries/:id/receive`, then `delivery_returns` if needed. Attachments go through the presigned `upload_url` endpoints.
6. Inventory: `stock_adjustments`, `stock_in_or_outs`, `wastes`, and the `/report/*` endpoints.
7. Reservations: `POST .../table_sessions`, optionally a deposit request, then reservation orders **[WIP]**.

**Design caveats**
- Keep requests under 60 per minute per key. Add retry with backoff on rejection. Sync endpoints have their own 10-minute limit.
- Handle both date formats (section 1). Quantities and prices must be strings.
- `[WIP]` endpoints may change without notice.
- Treat the API key like a password. It is also the HMAC key for the deposit webhook.

## 5. Source documentation quirks (verify with Runchise before relying on these)

1. **#73 "Get Products Last Price"** is documented as `POST /api/public/products`, the same method and path as Create Product (#61). The path is probably wrong in the docs.
2. **#106 "Sales By Product Daily"** has the same path as #105 (`GET /report/sales_by_category`). Its long description (not reproduced here) says page, item_per_page, start_date and end_date are required and results sort by location, product, date. The extra parameter that selects the daily grouping is not listed.
3. **#31 Create Delivery Return** has an empty body schema (`{"type":{},"properties":{}}`).
4. **#16** description says `payments_status` while the example body says `payment_status`.
5. **#57 / #58** list headers as query params. **#55-#58, #126, #127** use `{id}` instead of `:id` in paths.
6. **#40** example body shows only `type`, while its description says `food_integration_type`, `location_ids`, `is_select_all_location`, `exclude_location_ids`.
7. **#144 / #150** (void waste, void stock in/out) have descriptions copied from the waste create body, but the example body is just `{"void_notes": ""}`.
8. **#4** (PATCH update) shows a 201 sample response.
9. **#24** path contains a hard-coded example id (`25421`) instead of `:id`.
10. **#71 / #72** are GET requests whose example shows a raw body, which is not needed.
11. Typos kept as-is in field names, so use them exactly: `occassion`, `customer_food_alergy`, `subdize_promo_subject_mdr`, `locaiton_name` (in the sale transaction webhook sample).
12. Long descriptions were condensed here. Where a table of nested fields is summarised above (for example orders, products, promos), check the original Postman page for full per-field types.
