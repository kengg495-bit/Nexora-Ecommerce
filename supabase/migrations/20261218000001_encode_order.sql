-- =====================================================================
-- Encode an order: staff type in (or let the AI read) one order from a chat or screenshot.
-- Adds the delivery address and a note to orders, and one function that saves an order and its
-- items together. Money is bigint centavos. Costs come from the products, never from the form.
-- =====================================================================

alter table public.orders
  add column if not exists address text check (char_length(address) <= 500),
  add column if not exists notes   text check (char_length(notes) <= 1000);

-- p_order fields: ref, date, channel, payment, customer_name, customer_phone, address, city,
--   province, discount, shipping_fee_charged, notes (money in centavos).
-- p_items: [{product_id?, product, qty, unit_price}]. product_id must belong to this business;
--   without one, the product is matched by name or created (price only, no cost).
-- Refuses an order number that already exists, so encoding never overwrites an order.
create or replace function public.encode_order(p_business_id uuid, p_order jsonb, p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := nullif(trim(p_order ->> 'ref'), '');
  v_payment public.payment_method := coalesce(nullif(p_order ->> 'payment', ''), 'cod')::public.payment_method;
  v_discount bigint := coalesce((p_order ->> 'discount')::bigint, 0);
  v_ship bigint := coalesce((p_order ->> 'shipping_fee_charged')::bigint, 0);
  v_total bigint;
  v_order_id uuid;
  v_product_id uuid;
  l jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to add orders for this business';
  end if;
  if v_ref is null then raise exception 'missing order number'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'add at least one item';
  end if;
  if exists (select 1 from public.orders where business_id = p_business_id and external_ref = v_ref) then
    raise exception 'order number % is already used', v_ref using errcode = '23505';
  end if;

  select coalesce(sum((x ->> 'qty')::bigint * (x ->> 'unit_price')::bigint), 0) into v_total
  from jsonb_array_elements(p_items) x;

  insert into public.orders (
    business_id, external_ref, channel, order_date, customer_name, customer_phone, address, city, province,
    payment_method, status, discount_centavos, shipping_fee_charged_centavos, collect_amount_centavos,
    notes, payment_due_date)
  values (
    p_business_id, left(v_ref, 80), coalesce(nullif(p_order ->> 'channel', ''), 'other')::public.sales_channel,
    coalesce((p_order ->> 'date')::date, current_date),
    left(nullif(trim(p_order ->> 'customer_name'), ''), 200), left(nullif(trim(p_order ->> 'customer_phone'), ''), 40),
    left(nullif(trim(p_order ->> 'address'), ''), 500), left(nullif(trim(p_order ->> 'city'), ''), 100),
    left(nullif(trim(p_order ->> 'province'), ''), 100),
    v_payment, 'confirmed', v_discount, v_ship,
    case when v_payment = 'prepaid' then 0 else greatest(0, v_total - v_discount + v_ship) end,
    left(nullif(trim(p_order ->> 'notes'), ''), 1000),
    case when v_payment = 'credit_terms' then coalesce((p_order ->> 'date')::date, current_date) + 30 end)
  returning id into v_order_id;

  for l in select * from jsonb_array_elements(p_items) loop
    if coalesce(trim(l ->> 'product'), '') = '' then raise exception 'an item has no product name'; end if;
    if coalesce((l ->> 'qty')::int, 0) <= 0 then raise exception 'quantity must be at least 1'; end if;
    v_product_id := null;
    if nullif(l ->> 'product_id', '') is not null then
      select id into v_product_id from public.products
      where id = (l ->> 'product_id')::uuid and business_id = p_business_id;
      if v_product_id is null then raise exception 'unknown product'; end if;
    else
      select id into v_product_id from public.products
      where business_id = p_business_id and lower(name) = lower(trim(l ->> 'product'))
      order by created_at limit 1;
      if v_product_id is null then
        insert into public.products (business_id, name, selling_price_centavos)
        values (p_business_id, left(trim(l ->> 'product'), 200), (l ->> 'unit_price')::bigint)
        returning id into v_product_id;
      end if;
    end if;
    insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos)
    values (p_business_id, v_order_id, v_product_id, left(trim(l ->> 'product'), 200),
            (l ->> 'qty')::int, (l ->> 'unit_price')::bigint);
  end loop;

  return v_order_id;
end;
$$;
revoke execute on function public.encode_order(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.encode_order(uuid, jsonb, jsonb) to authenticated;
