# Phase 5 — Growth (after launch)

Start only after four weeks live, and choose the order from the data: member share, return rate and
redemption rate in the reports. Each item gets a short design note in `docs/crm/` before it is built.

| # | Feature | Why | Notes |
|---|---|---|---|
| G-01 | WhatsApp notices (stamps added, reward ready) | Higher read rate than email in Indonesia | Utility templates; costs per `06-messaging.md`; keep email as fallback |
| G-02 | Birthday reward | Cheap, well-liked | Marketing consent; one per year; code valid for the birthday month |
| G-03 | Win-back | Bring back lapsed regulars | "At risk" when the gap since last visit is twice the member's own usual gap; max one message per 30 days |
| G-04 | Referral | Growth from regulars | Both get stamps after the friend's first paid visit; cap per member |
| G-05 | Tiers | Reward the most loyal | Based on visits in the last 90 days, not lifetime; perks are rewards, not discounts on every bill |
| G-06 | Campaign broadcasts | Owner-driven promos | Segment builder (visits, last visit, birthday month); consent enforced; send-time limits |
| G-07 | Apple/Google Wallet pass | QR without opening the site | Pass updated when stamps change |
| G-08 | Delivery orders earn | Members ordering on GrabFood/GoFood | Only if the platform order exposes the customer's phone and the owner wants it |
| G-09 | Reuse for other clients | JEXA product | Extract `src/crm` into a JEXA service; JEXA POS adapter; see the design discussion of 15 Dec 2026 |
