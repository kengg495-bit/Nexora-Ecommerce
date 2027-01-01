-- =====================================================================
-- Ads Analyst: which campaigns really earn after returns, fees and ad spend.
--   * orders.campaign: the campaign, video or vlogger an order came from (typed in Encode or read from a file);
--   * tag_orders(): saves the tags of an uploaded order file;
--   * ad_report(): the sums per campaign (the advice itself is in web/src/lib/adsAnalyst.ts).
-- Adds only: nothing that exists is changed or deleted. Safe to run more than once.
-- =====================================================================

-- null = not tagged. Verity never guesses a tag.
alter table public.orders
  add column if not exists campaign text check (char_length(campaign) between 1 and 200);

-- One name however it was typed: spaces tidied, at most 200 letters, null when empty. Same as cleanCampaign() in the app.
create or replace function public.clean_campaign(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(p, '\s+', ' ', 'g')), 200)), '');
$$;
revoke all on function public.clean_campaign(text) from public, anon;
grant execute on function public.clean_campaign(text) to authenticated, service_role;

-- p_rows: [{ref, campaign, row}]. The first line of an order that has a campaign wins. A line without one
-- changes nothing, so an older file never removes a tag. Runs with the caller's own rights. Returns the orders changed.
create or replace function public.tag_orders(p_business_id uuid, p_rows jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_changed integer;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to tag orders for this business';
  end if;
  update public.orders o set campaign = t.campaign
  from (
    select distinct on (r ->> 'ref') r ->> 'ref' as ref, public.clean_campaign(r ->> 'campaign') as campaign
    from jsonb_array_elements(p_rows) r
    where public.clean_campaign(r ->> 'campaign') is not null
    order by r ->> 'ref', (r ->> 'row')::int
  ) t
  where o.business_id = p_business_id and o.external_ref = t.ref and o.campaign is distinct from t.campaign;
  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;
revoke all on function public.tag_orders(uuid, jsonb) from public, anon;
grant execute on function public.tag_orders(uuid, jsonb) to authenticated;

-- One row per campaign name, big or small letters alike. The row with no name holds untagged orders and unnamed ad spend.
-- Orders count by order date and ads by the day spent. Cancelled orders are left out.
-- Security definer because product costs are hidden from people; only those who may see money get rows.
create or replace function public.ad_report(p_business_id uuid, p_from date, p_to date)
returns table (
  campaign text, spend bigint, last_spend date, orders bigint, delivered bigint, returned bigint, waiting bigint,
  done_profit bigint, waiting_profit bigint, no_cost bigint
)
language sql stable security definer set search_path = '' as $$
  with a as (
    select coalesce(lower(public.clean_campaign(s.campaign_name)), '') as k, max(public.clean_campaign(s.campaign_name)) as name,
           sum(s.amount_centavos)::bigint as spend, max(s.spend_date) as last_spend
    from public.ad_spend s
    where s.business_id = p_business_id and s.spend_date between p_from and p_to and public.can_see_money(p_business_id)
    group by 1
  ),
  o as (
    select coalesce(lower(public.clean_campaign(r.campaign)), '') as k, max(public.clean_campaign(r.campaign)) as name,
           count(*) as orders,
           count(*) filter (where p.status = 'delivered') as delivered,
           count(*) filter (where p.status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')) as returned,
           count(*) filter (where p.status in ('pending', 'confirmed', 'shipped')) as waiting,
           coalesce(sum(p.contribution_centavos) filter (where p.status not in ('pending', 'confirmed', 'shipped')), 0)::bigint as done_profit,
           coalesce(sum(p.contribution_centavos) filter (where p.status in ('pending', 'confirmed', 'shipped')), 0)::bigint as waiting_profit,
           count(*) filter (where p.status in ('pending', 'confirmed', 'shipped', 'delivered') and exists (
             select 1 from public.order_items i where i.order_id = r.id and i.unit_cost_centavos = 0)) as no_cost
    from public.orders r
    join public.order_profit p on p.order_id = r.id and p.business_id = p_business_id and p.order_date between p_from and p_to
    where r.business_id = p_business_id and r.order_date between p_from and p_to and r.status <> 'cancelled'
      and public.can_see_money(p_business_id)
    group by 1
  )
  select coalesce(a.name, o.name), coalesce(a.spend, 0)::bigint, a.last_spend, coalesce(o.orders, 0), coalesce(o.delivered, 0),
         coalesce(o.returned, 0), coalesce(o.waiting, 0), coalesce(o.done_profit, 0)::bigint, coalesce(o.waiting_profit, 0)::bigint,
         coalesce(o.no_cost, 0)
  from a full join o on o.k = a.k
  order by coalesce(a.k, o.k) <> '', 2 desc, 1;  -- the row with no name first, so a long list never cuts it off
$$;
revoke all on function public.ad_report(uuid, date, date) from public, anon;
grant execute on function public.ad_report(uuid, date, date) to authenticated;
