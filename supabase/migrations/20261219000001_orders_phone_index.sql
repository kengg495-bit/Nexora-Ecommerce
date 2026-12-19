-- =====================================================================
-- Phase 4: speed up buyer look-ups by phone.
-- Used by the duplicate-buyer warning and the COD Risk Check when encoding an order.
-- Adds an index only: no data changes, safe to run more than once.
-- =====================================================================

create index if not exists orders_business_phone_idx
  on public.orders (business_id, customer_phone)
  where customer_phone is not null;
