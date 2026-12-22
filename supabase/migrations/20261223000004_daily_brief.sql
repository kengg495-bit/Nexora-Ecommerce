-- =====================================================================
-- Phase 5.8: Daily Brief email. Every morning (8 AM Manila) owners, admins and finance get yesterday's
-- sales and profit, plus what needs attention. Sent by the web app's daily job (Vercel cron) with the
-- server-only Supabase secret key: these functions are for service_role only, never for signed-in users.
-- =====================================================================

-- ---------- 1. Each member can turn the email off (on by default) ----------
alter table public.business_members add column if not exists daily_brief boolean not null default true;

create or replace function public.set_daily_brief(p_business_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.business_members set daily_brief = coalesce(p_on, true)
  where business_id = p_business_id and user_id = (select auth.uid());
  if not found then raise exception 'not a member of this business'; end if;
end $$;
revoke all on function public.set_daily_brief(uuid, boolean) from public, anon;
grant execute on function public.set_daily_brief(uuid, boolean) to authenticated;

-- ---------- 2. One email per person, business and day (a retried job sends nothing twice) ----------
create table if not exists public.daily_brief_log (
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  brief_day    date not null,
  status       text not null check (status in ('sent', 'failed')),
  detail       text,
  created_at   timestamptz not null default now(),
  primary key (business_id, user_id, brief_day)
);
alter table public.daily_brief_log enable row level security;
-- No policies: signed-in users read and write nothing here. The job uses service_role.
revoke all on public.daily_brief_log from anon, authenticated;

-- ---------- 3. Who gets a brief for this day ----------
-- Owners, admins and finance with the email on, in businesses that have orders, not yet sent today.
create or replace function public.daily_brief_recipients(p_day date)
returns table (business_id uuid, business_name text, user_id uuid, email text, role public.member_role)
language sql stable security definer set search_path = '' as $$
  select m.business_id, b.name, m.user_id, u.email::text, m.role
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  join auth.users u on u.id = m.user_id
  where m.role in ('owner', 'admin', 'finance') and m.daily_brief and u.email is not null
    and exists (select 1 from public.orders o where o.business_id = m.business_id)
    and not exists (select 1 from public.daily_brief_log l
                    where l.business_id = m.business_id and l.user_id = m.user_id and l.brief_day = p_day
                      and l.status = 'sent')
  order by b.name, m.role;
$$;
revoke all on function public.daily_brief_recipients(date) from public, anon, authenticated;
grant execute on function public.daily_brief_recipients(date) to service_role;

-- ---------- 4. The numbers for one brief, read as that member (so money rules still apply) ----------
create or replace function public.daily_brief_data(p_business_id uuid, p_user_id uuid, p_day date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_from date := p_day - 29;           -- the last 30 days, for rates and money owed
  day_b record; day_s record; m_b record; m_s record;
  v_losers jsonb; v_unpaid record; v_cod bigint; v_late bigint; v_stock record; v_claim record;
begin
  -- Read as the member: has_role, can_see_money and row rules all use auth.uid().
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  if not public.has_role(p_business_id, '{owner,admin,finance}') then
    raise exception 'this member does not get the daily brief';
  end if;

  select * into day_b from public.profit_breakdown(p_business_id, p_day, p_day);
  select * into day_s from public.profit_summary(p_business_id, p_day, p_day);
  select * into m_b from public.profit_breakdown(p_business_id, v_from, p_day);
  select * into m_s from public.profit_summary(p_business_id, v_from, p_day);

  select coalesce(jsonb_agg(jsonb_build_object('name', product_name, 'profit', profit_centavos) order by profit_centavos), '[]'::jsonb)
  into v_losers
  from (select product_name, profit_centavos from public.profit_by_product(p_business_id, v_from, p_day)
        where profit_centavos < 0 order by profit_centavos limit 3) x;

  -- Same rules as Home's "Needs attention".
  select count(*) as n, coalesce(sum(collect_amount_centavos), 0)::bigint as c into v_unpaid
  from public.orders
  where business_id = p_business_id and status = 'delivered' and settlement_status in ('pending', 'disputed')
    and payment_method in ('cod', 'cop', 'marketplace') and collected_by in ('courier', 'platform')
    and coalesce(delivered_at::date, order_date + 4) < p_day + 1 - 10;
  select count(*) into v_cod from public.ai_actions
  where business_id = p_business_id and status = 'needs_ok' and kind = 'cod_confirm';
  select count(*) into v_late from public.orders
  where business_id = p_business_id and status in ('pending', 'confirmed') and order_date < p_day + 1 - 2;
  select count(*) filter (where stock_on_hand <= 0) as out_n,
         count(*) filter (where stock_on_hand > 0 and stock_on_hand <= low_stock_at) as low_n
  into v_stock
  from public.products where business_id = p_business_id and is_active and stock_tracked;
  select count(*) as n, coalesce(sum(amount_centavos), 0)::bigint as c into v_claim
  from public.recovery_cases(p_business_id) where claim_status is null;

  return jsonb_build_object(
    'day', p_day,
    'orders', day_s.orders_count,
    'delivered_sales', day_b.delivered_revenue_centavos,
    'estimated_profit', day_b.estimated_profit_centavos,
    'ad_spend', day_b.ad_spend_centavos,
    'owed', m_s.awaiting_settlement_centavos,
    'overdue', m_s.overdue_centavos,
    'rts_rate_bps', m_s.rts_rate_bps,
    'finished', m_s.delivered_count + m_s.rts_count,
    'missing_cost', m_b.products_missing_cost,
    'losers', v_losers,
    'unpaid_count', v_unpaid.n, 'unpaid', v_unpaid.c,
    'cod_to_confirm', v_cod,
    'late_to_ship', v_late,
    'stock_out', v_stock.out_n, 'stock_low', v_stock.low_n,
    'to_claim_count', v_claim.n, 'to_claim', v_claim.c
  );
end $$;
revoke all on function public.daily_brief_data(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.daily_brief_data(uuid, uuid, date) to service_role;
