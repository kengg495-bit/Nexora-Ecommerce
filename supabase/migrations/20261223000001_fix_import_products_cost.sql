-- Fix: the "Products and costs" import failed with "permission denied for table products"
-- when a product already existed (for example after an orders upload, which Home asks for first).
-- import_products() runs as the signed-in user, and its cost UPDATE compared against
-- unit_cost_centavos in the WHERE clause. Reading that column is not granted to signed-in users
-- (costs are hidden from staff on purpose), so the whole row failed.
-- The new version sets the cost without reading it. The triggers already do the rest:
-- guard_unit_cost blocks staff only when the cost really changes, and products_backfill_cost
-- only acts when it changed.
create or replace function public.import_products(p_business_id uuid, p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_id uuid;
  created int := 0;
  updated int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to import for this business';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      if coalesce(r ->> 'name', '') = '' then raise exception 'missing product name'; end if;
      v_id := null;
      if coalesce(r ->> 'sku', '') <> '' then
        select id into v_id from public.products where business_id = p_business_id and sku = r ->> 'sku';
      end if;
      if v_id is null then
        select id into v_id from public.products
        where business_id = p_business_id and lower(name) = lower(r ->> 'name') order by created_at limit 1;
      end if;
      if v_id is null then
        insert into public.products (business_id, sku, name, selling_price_centavos, unit_cost_centavos)
        values (p_business_id, nullif(r ->> 'sku', ''), left(r ->> 'name', 200),
                coalesce((r ->> 'price')::bigint, 0), coalesce((r ->> 'cost')::bigint, 0));
        created := created + 1;
      else
        update public.products set
          sku = coalesce(nullif(r ->> 'sku', ''), sku),
          selling_price_centavos = coalesce((r ->> 'price')::bigint, selling_price_centavos)
        where id = v_id;
        if r ? 'cost' then
          update public.products set unit_cost_centavos = (r ->> 'cost')::bigint where id = v_id;
        end if;
        updated := updated + 1;
      end if;
    exception when others then
      errors := errors || jsonb_build_object('row', (r ->> 'row')::int, 'ref', r ->> 'name', 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated, 'errors', errors);
end;
$$;
