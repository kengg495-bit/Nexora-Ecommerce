-- Phase 6.2 Try with a sample shop: uploads made by the sample shop are marked, so one click removes them.
alter table public.data_imports add column if not exists is_sample boolean not null default false;

-- Removes everything the sample shop added: its orders (their items, claims and report lines go with them),
-- its ad spend, its report lines with no order, its sample products (only if no other order uses them) and the
-- upload records. The seller's own uploads are never touched: an order re-uploaded from the seller's own file
-- belongs to that upload from then on.
create or replace function public.remove_sample_shop(p_business_id uuid, p_skus text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_orders int := 0;
  v_products int := 0;
begin
  if not public.has_role(p_business_id, '{owner,admin}') then
    raise exception 'Only the owner or an admin can remove the sample shop.' using errcode = 'insufficient_privilege';
  end if;

  delete from public.settlement_lines
   where business_id = p_business_id
     and import_id in (select id from public.data_imports where business_id = p_business_id and is_sample);
  delete from public.ad_spend
   where business_id = p_business_id
     and import_id in (select id from public.data_imports where business_id = p_business_id and is_sample);
  delete from public.orders
   where business_id = p_business_id
     and import_id in (select id from public.data_imports where business_id = p_business_id and is_sample);
  get diagnostics v_orders = row_count;
  -- Orders the payout report verified point at the report's upload only in their note, so nothing else links here.
  delete from public.products p
   where p.business_id = p_business_id
     and p.sku = any(coalesce(p_skus, '{}'))
     and not exists (select 1 from public.order_items oi where oi.product_id = p.id);
  get diagnostics v_products = row_count;
  delete from public.data_imports where business_id = p_business_id and is_sample;

  return jsonb_build_object('orders', v_orders, 'products', v_products);
end $$;
revoke all on function public.remove_sample_shop(uuid, text[]) from public, anon;
grant execute on function public.remove_sample_shop(uuid, text[]) to authenticated;
