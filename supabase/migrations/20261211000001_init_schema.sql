-- =====================================================================
-- Nexora MVP schema: multi-tenant tables, row level security, audit log
-- Status: PLAN ONLY. Do not run on Supabase until KENNETH approves.
-- Money rule: every amount is a whole number of centavos (bigint).
--   PHP 599.00 is stored as 59900. No float, no numeric with decimals.
-- =====================================================================

-- ---------- 1. Enum types (fixed lists of allowed values) ----------
create type public.member_role       as enum ('owner', 'admin', 'staff', 'viewer');
create type public.payment_method    as enum (
  'cod',           -- cash on delivery: courier collects at the door, remits later
  'cop',           -- cash on pickup: buyer pays when claiming at a courier branch or the seller's store
  'prepaid',       -- paid before shipping: GCash, Maya, bank transfer, card
  'marketplace',   -- Shopee, Lazada, TikTok Shop collect and pay the seller out later
  'credit_terms',  -- pay later by a due date (resellers, B2B, utang)
  'other'
);
create type public.collector         as enum ('courier', 'platform', 'seller');
create type public.order_status      as enum (
  'pending',             -- order received, not yet confirmed
  'confirmed',           -- seller confirmed with buyer
  'shipped',             -- handed to courier, in transit
  'delivered',           -- buyer received or picked up the order
  'refused',             -- buyer refused at the door (RTS)
  'failed_delivery',     -- courier could not deliver (RTS)
  'unclaimed',           -- COP parcel never picked up (RTS)
  'returned_to_seller',  -- parcel came back for another reason (RTS)
  'cancelled'            -- cancelled before it was shipped
);
-- Settlement = the money actually reaching the seller: courier remittance, marketplace payout,
-- or the buyer paying a credit-terms invoice. Prepaid orders have nothing to settle.
create type public.settlement_status as enum ('not_applicable', 'pending', 'settled', 'disputed');
create type public.return_condition  as enum ('resellable', 'damaged', 'lost');
create type public.data_confidence   as enum ('estimated', 'verified');
create type public.sales_channel     as enum ('facebook', 'instagram', 'tiktok', 'shopee', 'lazada', 'website', 'other');
create type public.ad_platform       as enum ('meta', 'tiktok', 'google', 'shopee', 'lazada', 'other');
create type public.expense_category  as enum ('packaging', 'salaries', 'rent', 'software', 'utilities', 'transport', 'other');
create type public.import_kind       as enum ('orders', 'order_status', 'settlement', 'ad_spend', 'expenses', 'products');
create type public.import_status     as enum ('uploaded', 'processing', 'completed', 'failed');

-- ---------- 2. Helper: keep updated_at fresh ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- 3. Businesses (the tenant) ----------
create table public.businesses (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (char_length(name) between 1 and 120),
  currency               char(3) not null default 'PHP',
  timezone               text not null default 'Asia/Manila',
  -- Estimate settings, in basis points (bps): 10000 bps = 100%.
  -- The seller sets these during onboarding. Defaults are placeholders.
  collection_fee_bps     integer not null default 0     check (collection_fee_bps between 0 and 10000), -- courier COD/COP fee
  est_delivery_rate_bps  integer not null default 10000 check (est_delivery_rate_bps between 0 and 10000),
  rts_fee_bps            integer not null default 10000 check (rts_fee_bps between 0 and 30000),
  created_by             uuid not null references auth.users (id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- ---------- 4. Members and roles ----------
create table public.business_members (
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         public.member_role not null default 'staff',
  created_at   timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_idx on public.business_members (user_id);

-- ---------- 5. Data imports (one row per CSV upload) ----------
create table public.data_imports (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  kind           public.import_kind not null,
  file_name      text not null,
  source_label   text,                         -- e.g. 'courier remittance report', 'Meta Ads export'
  status         public.import_status not null default 'uploaded',
  row_count      integer not null default 0 check (row_count >= 0),
  success_count  integer not null default 0 check (success_count >= 0),
  error_count    integer not null default 0 check (error_count >= 0),
  errors         jsonb not null default '[]'::jsonb,   -- [{ "row": 12, "message": "..." }]
  created_by     uuid references auth.users (id) default auth.uid(),
  created_at     timestamptz not null default now(),
  completed_at   timestamptz,
  unique (id, business_id)
);

-- ---------- 6. Products ----------
create table public.products (
  id                      uuid primary key default gen_random_uuid(),
  business_id             uuid not null references public.businesses (id) on delete cascade,
  sku                     text,
  name                    text not null check (char_length(name) between 1 and 200),
  selling_price_centavos  bigint not null default 0 check (selling_price_centavos >= 0),
  unit_cost_centavos      bigint not null default 0 check (unit_cost_centavos >= 0),
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (business_id, sku),
  unique (id, business_id)
);

-- ---------- 7. Orders (with COD, COP and other payment terms) ----------
create table public.orders (
  id                              uuid primary key default gen_random_uuid(),
  business_id                     uuid not null references public.businesses (id) on delete cascade,
  external_ref                    text,          -- order no. from Shopee, FB, or the seller's sheet
  channel                         public.sales_channel not null default 'other',
  order_date                      date not null,
  customer_name                   text,
  customer_phone                  text,
  province                        text,
  city                            text,

  payment_method                  public.payment_method not null default 'cod',
  collected_by                    public.collector not null,  -- filled in by trigger if left blank
  payment_due_date                date,                       -- required for credit_terms
  status                          public.order_status not null default 'pending',

  -- Money, all in centavos
  discount_centavos               bigint not null default 0 check (discount_centavos >= 0),
  shipping_fee_charged_centavos   bigint not null default 0 check (shipping_fee_charged_centavos >= 0), -- buyer paid
  shipping_cost_centavos          bigint not null default 0 check (shipping_cost_centavos >= 0),        -- seller pays courier
  packaging_cost_centavos         bigint not null default 0 check (packaging_cost_centavos >= 0),
  platform_fee_centavos           bigint not null default 0 check (platform_fee_centavos >= 0),          -- marketplace commission
  collect_amount_centavos         bigint not null default 0 check (collect_amount_centavos >= 0),        -- still to be paid by the buyer
  collection_fee_centavos         bigint check (collection_fee_centavos >= 0),          -- courier COD/COP fee; NULL = unknown, use estimate
  return_shipping_cost_centavos   bigint check (return_shipping_cost_centavos >= 0),    -- NULL = unknown, use estimate

  -- Delivery and return
  courier                         text,
  tracking_number                 text,
  shipped_at                      timestamptz,
  delivered_at                    timestamptz,
  failed_attempts                 smallint not null default 0 check (failed_attempts >= 0),
  rts_reason                      text,
  returned_at                     timestamptz,
  return_condition                public.return_condition,   -- NULL = not yet received back

  -- Settlement (courier remittance, marketplace payout, or buyer paying a credit invoice)
  settlement_status               public.settlement_status not null,  -- filled in by trigger if left blank
  settled_amount_centavos         bigint check (settled_amount_centavos >= 0),
  settled_on                      date,
  settlement_ref                  text,

  -- Estimated vs verified
  data_confidence                 public.data_confidence not null default 'estimated',
  verification_source             text,          -- e.g. 'courier remittance report 2026-12-05'
  verified_at                     timestamptz,
  verified_by                     uuid references auth.users (id),

  import_id                       uuid,
  created_by                      uuid references auth.users (id) default auth.uid(),
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),

  unique (business_id, external_ref),
  unique (id, business_id),
  foreign key (import_id, business_id) references public.data_imports (id, business_id),

  constraint prepaid_has_nothing_to_collect
    check (payment_method <> 'prepaid' or (collect_amount_centavos = 0 and settlement_status = 'not_applicable')),
  constraint credit_terms_need_due_date
    check (payment_method <> 'credit_terms' or payment_due_date is not null),
  constraint settled_needs_amount
    check (settlement_status <> 'settled' or (settled_amount_centavos is not null and settled_on is not null)),
  constraint verified_needs_evidence
    check (data_confidence = 'estimated' or (verification_source is not null and verified_at is not null))
);
create index orders_business_date_idx on public.orders (business_id, order_date);
create index orders_business_status_idx on public.orders (business_id, status);

-- ---------- 8. Order items (price and cost frozen at order time) ----------
create table public.order_items (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null,
  order_id              uuid not null,
  product_id            uuid,
  product_name          text not null,           -- copy, so old orders survive a product rename
  quantity              integer not null check (quantity > 0),
  unit_price_centavos   bigint not null check (unit_price_centavos >= 0),
  unit_cost_centavos    bigint not null check (unit_cost_centavos >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  -- Composite keys: an item can never point at another business's order or product.
  foreign key (order_id, business_id)   references public.orders (id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products (id, business_id)
);
create index order_items_order_idx on public.order_items (order_id);

-- ---------- 9. Ad spend ----------
create table public.ad_spend (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  spend_date       date not null,
  platform         public.ad_platform not null,
  campaign_name    text,
  amount_centavos  bigint not null check (amount_centavos >= 0),
  data_confidence  public.data_confidence not null default 'estimated', -- verified = from platform billing/export
  source           text,
  import_id        uuid,
  created_by       uuid references auth.users (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (import_id, business_id) references public.data_imports (id, business_id)
);
create index ad_spend_business_date_idx on public.ad_spend (business_id, spend_date);

-- ---------- 10. Expenses ----------
create table public.expenses (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  expense_date     date not null,
  category         public.expense_category not null default 'other',
  description      text,
  amount_centavos  bigint not null check (amount_centavos > 0),
  data_confidence  public.data_confidence not null default 'estimated', -- verified = has receipt
  receipt_ref      text,
  import_id        uuid,
  created_by       uuid references auth.users (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (import_id, business_id) references public.data_imports (id, business_id)
);
create index expenses_business_date_idx on public.expenses (business_id, expense_date);

-- ---------- 11. Audit log (written only by triggers) ----------
-- No foreign key on business_id, so the history survives a deleted business.
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  business_id  uuid not null,
  actor_id     uuid,
  table_name   text not null,
  record_id    uuid,
  action       text not null check (action in ('insert', 'update', 'delete')),
  old_data     jsonb,
  new_data     jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_business_time_idx on public.audit_logs (business_id, created_at desc);

-- ---------- 12. updated_at triggers ----------
create trigger businesses_updated_at  before update on public.businesses  for each row execute function public.set_updated_at();
create trigger products_updated_at    before update on public.products    for each row execute function public.set_updated_at();
create trigger orders_updated_at      before update on public.orders      for each row execute function public.set_updated_at();
create trigger order_items_updated_at before update on public.order_items for each row execute function public.set_updated_at();
create trigger ad_spend_updated_at    before update on public.ad_spend    for each row execute function public.set_updated_at();
create trigger expenses_updated_at    before update on public.expenses    for each row execute function public.set_updated_at();

-- Payment defaults, so the app does not have to remember them:
--   who collects: COD/COP -> courier, marketplace -> platform, everything else -> seller
--   (for COP picked up at the seller's own store, the app sends collected_by = 'seller')
--   settlement: prepaid -> not_applicable, everything else -> pending
create or replace function public.orders_set_payment_defaults()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- If the payment method changes and nobody set collected_by by hand, work it out again.
  if tg_op = 'UPDATE' and new.payment_method is distinct from old.payment_method
     and new.collected_by is not distinct from old.collected_by then
    new.collected_by := null;
  end if;
  if new.collected_by is null then
    new.collected_by := case new.payment_method
      when 'cod' then 'courier'
      when 'cop' then 'courier'
      when 'marketplace' then 'platform'
      else 'seller'
    end::public.collector;
  end if;
  if new.payment_method = 'prepaid' then
    new.settlement_status := 'not_applicable';
  elsif new.settlement_status is null or new.settlement_status = 'not_applicable' then
    new.settlement_status := 'pending';
  end if;
  return new;
end;
$$;
create trigger orders_payment_defaults before insert or update of payment_method on public.orders
  for each row execute function public.orders_set_payment_defaults();

-- ---------- 13. Audit trigger ----------
create or replace function public.write_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  row_data jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_logs (business_id, actor_id, table_name, record_id, action, old_data, new_data)
  values (
    (row_data ->> 'business_id')::uuid,
    auth.uid(),
    tg_table_name,
    (row_data ->> 'id')::uuid,
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger products_audit    after insert or update or delete on public.products    for each row execute function public.write_audit_log();
create trigger orders_audit      after insert or update or delete on public.orders      for each row execute function public.write_audit_log();
create trigger order_items_audit after insert or update or delete on public.order_items for each row execute function public.write_audit_log();
create trigger ad_spend_audit    after insert or update or delete on public.ad_spend    for each row execute function public.write_audit_log();
create trigger expenses_audit    after insert or update or delete on public.expenses    for each row execute function public.write_audit_log();
create trigger members_audit     after insert or update or delete on public.business_members for each row execute function public.write_audit_log();

-- ---------- 14. RLS helper functions ----------
-- security definer: they can read business_members without hitting its own RLS (avoids a loop).
create or replace function public.is_member(p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_role(p_business_id uuid, p_roles public.member_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid()) and m.role = any (p_roles)
  );
$$;

-- ---------- 15. Create a business + owner membership in one step ----------
create or replace function public.create_business(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.businesses (name, created_by) values (p_name, auth.uid()) returning id into new_id;
  insert into public.business_members (business_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;

-- ---------- 16. Turn on row level security ----------
alter table public.businesses       enable row level security;
alter table public.business_members enable row level security;
alter table public.data_imports     enable row level security;
alter table public.products         enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.ad_spend         enable row level security;
alter table public.expenses         enable row level security;
alter table public.audit_logs       enable row level security;

-- businesses: members read; owner/admin edit; owner deletes; creation only via create_business()
create policy businesses_select on public.businesses for select to authenticated using (public.is_member(id));
create policy businesses_update on public.businesses for update to authenticated
  using (public.has_role(id, '{owner,admin}')) with check (public.has_role(id, '{owner,admin}'));
create policy businesses_delete on public.businesses for delete to authenticated using (public.has_role(id, '{owner}'));

-- business_members: members see the team; only the owner manages it
create policy members_select on public.business_members for select to authenticated using (public.is_member(business_id));
create policy members_insert on public.business_members for insert to authenticated with check (public.has_role(business_id, '{owner}'));
create policy members_update on public.business_members for update to authenticated
  using (public.has_role(business_id, '{owner}')) with check (public.has_role(business_id, '{owner}'));
create policy members_delete on public.business_members for delete to authenticated using (public.has_role(business_id, '{owner}'));

-- Same four policies for every data table: viewers read, staff and up write, owner/admin delete.
create policy data_imports_select on public.data_imports for select to authenticated using (public.is_member(business_id));
create policy data_imports_insert on public.data_imports for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy data_imports_update on public.data_imports for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy data_imports_delete on public.data_imports for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

create policy products_select on public.products for select to authenticated using (public.is_member(business_id));
create policy products_insert on public.products for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy products_update on public.products for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy products_delete on public.products for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

create policy orders_select on public.orders for select to authenticated using (public.is_member(business_id));
create policy orders_insert on public.orders for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy orders_update on public.orders for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy orders_delete on public.orders for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

create policy order_items_select on public.order_items for select to authenticated using (public.is_member(business_id));
create policy order_items_insert on public.order_items for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy order_items_update on public.order_items for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy order_items_delete on public.order_items for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

create policy ad_spend_select on public.ad_spend for select to authenticated using (public.is_member(business_id));
create policy ad_spend_insert on public.ad_spend for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy ad_spend_update on public.ad_spend for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy ad_spend_delete on public.ad_spend for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

create policy expenses_select on public.expenses for select to authenticated using (public.is_member(business_id));
create policy expenses_insert on public.expenses for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy expenses_update on public.expenses for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy expenses_delete on public.expenses for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));

-- audit_logs: owner/admin read; nobody writes directly (only the trigger)
create policy audit_logs_select on public.audit_logs for select to authenticated using (public.has_role(business_id, '{owner,admin}'));

-- ---------- 17. Grants: signed-in users only, never the public anon role ----------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.businesses, public.business_members, public.data_imports, public.products,
  public.orders, public.order_items, public.ad_spend, public.expenses
  to authenticated;
grant select on public.audit_logs to authenticated;
revoke execute on function public.create_business(text) from public, anon;
grant execute on function public.create_business(text) to authenticated;
