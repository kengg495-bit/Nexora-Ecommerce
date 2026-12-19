-- Phase 4: packing proof photo. One photo per order, taken while packing, kept 60 days.
-- Files live in a private Storage bucket "packing-proof" at <business_id>/<order_id>/<random>.jpg|webp.
-- Safe to run more than once.

alter table public.orders
  add column if not exists packing_photo_path text,
  add column if not exists packing_photo_at timestamptz;

-- The path must point inside this order's own folder, so nobody can link another shop's photo.
alter table public.orders drop constraint if exists orders_packing_photo_path_check;
alter table public.orders add constraint orders_packing_photo_path_check check (
  packing_photo_path is null
  or (packing_photo_at is not null
      and packing_photo_path ~ ('^' || business_id::text || '/' || id::text || '/[0-9a-f-]{36}\.(jpg|webp)$'))
);

-- Who may look at (p_write false) or add/remove (p_write true) a file in the bucket.
-- Members see their shop's photos; owner, admin and staff (finance counts as staff) add them,
-- and only into the folder of an order of their own shop.
create or replace function public.packing_photo_allowed(p_name text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  parts text[] := string_to_array(p_name, '/');
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  biz uuid;
begin
  if coalesce(array_length(parts, 1), 0) <> 3 or parts[1] !~ uuid_re or parts[2] !~ uuid_re then
    return false;
  end if;
  biz := parts[1]::uuid;
  if not p_write then
    return public.is_member(biz);
  end if;
  return public.has_role(biz, '{owner,admin,staff}')
    and exists (select 1 from public.orders o where o.id = parts[2]::uuid and o.business_id = biz);
end;
$$;
revoke all on function public.packing_photo_allowed(text, boolean) from public, anon;
grant execute on function public.packing_photo_allowed(text, boolean) to authenticated;

-- The bucket and its rules. Skipped on a plain Postgres without Supabase Storage (end-to-end tests).
do $do$
begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'No Supabase Storage here: skipping the packing-proof bucket.';
    return;
  end if;
  -- Private; 1 MB per file at most (the app shrinks photos to about 100-200 KB first).
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('packing-proof', 'packing-proof', false, 1048576, array['image/jpeg', 'image/webp'])
  on conflict (id) do update
    set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  execute 'drop policy if exists packing_proof_select on storage.objects';
  execute 'drop policy if exists packing_proof_insert on storage.objects';
  execute 'drop policy if exists packing_proof_delete on storage.objects';
  execute $p$create policy packing_proof_select on storage.objects for select to authenticated
    using (bucket_id = 'packing-proof' and public.packing_photo_allowed(name, false))$p$;
  execute $p$create policy packing_proof_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'packing-proof' and public.packing_photo_allowed(name, true))$p$;
  execute $p$create policy packing_proof_delete on storage.objects for delete to authenticated
    using (bucket_id = 'packing-proof' and public.packing_photo_allowed(name, true))$p$;
end
$do$;
