-- =====================================================================
-- Shipping details: Verity asks the shop once, then every courier booking already has its answers.
--   businesses.ship_from            the sender on the waybill: name, phone, street, city, province
--   businesses.parcel_weight_grams  the usual parcel, used when a product has no weight of its own
--   businesses.parcel_category      what the courier form asks for
--   products.weight_grams           one packed piece
-- Members read them (staff book parcels); the existing rules decide who may change them:
-- the owner and admins for the business, the owner, admins and staff for products.
-- Safe to run more than once.
-- =====================================================================

alter table public.businesses
  add column if not exists ship_from jsonb
    check (ship_from is null or (jsonb_typeof(ship_from) = 'object' and char_length(ship_from::text) <= 1500)),
  add column if not exists parcel_weight_grams integer check (parcel_weight_grams between 1 and 100000),
  add column if not exists parcel_category text not null default 'PARCEL'
    check (parcel_category in ('PARCEL', 'ELECTRONIC', 'DOCUMENT'));

alter table public.products
  add column if not exists weight_grams integer check (weight_grams between 1 and 100000);

-- Products are read through a column list (costs are hidden), so the new column needs its own grant.
grant select (weight_grams) on public.products to authenticated;
