-- Phase 4 checks: packing proof photo. Only the shop sees its photos; only writers add them, and only into
-- the folder of their own order; the order can only point at its own folder.
-- Run after 07 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…, finance 9999…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos) values
 ('eeeeeeee-1111-0000-0000-000000000001', :'bid', 'PHOTO-1', current_date, 'cod', 'confirmed', 50000);

do $$ begin
  assert (select public from storage.buckets where id = 'packing-proof') = false, 'the bucket is private';
  assert (select file_size_limit from storage.buckets where id = 'packing-proof') = 1048576, '1 MB per file';
end $$;

set role authenticated;

-- Staff add a photo for their own order and point the order at it.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b text := current_setting('nx.bid'); o text := 'eeeeeeee-1111-0000-0000-000000000001'; begin
  insert into storage.objects (bucket_id, name) values ('packing-proof', b || '/' || o || '/0f0f0f0f-0000-4000-8000-000000000001.jpg');
  update public.orders set packing_photo_path = b || '/' || o || '/0f0f0f0f-0000-4000-8000-000000000001.jpg', packing_photo_at = now()
    where id = o::uuid;
  assert (select packing_photo_path is not null from public.orders where id = o::uuid), 'staff saved the photo on the order';

  begin
    insert into storage.objects (bucket_id, name) values ('packing-proof', b || '/eeeeeeee-1111-0000-0000-00000000ffff/0f0f0f0f-0000-4000-8000-000000000002.jpg');
    assert false, 'a folder for an order that does not exist must fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('packing-proof', b || '/../x.jpg');
    assert false, 'a strange path must fail';
  exception when insufficient_privilege then null; end;
  begin
    update public.orders set packing_photo_path = '11111111-1111-1111-1111-111111111111/' || o || '/0f0f0f0f-0000-4000-8000-000000000001.jpg'
      where id = o::uuid;
    assert false, 'the order must point only at its own folder';
  exception when check_violation then null; end;
  begin
    update public.orders set packing_photo_path = b || '/' || o || '/0f0f0f0f-0000-4000-8000-000000000001.jpg', packing_photo_at = null
      where id = o::uuid;
    assert false, 'a photo needs the time it was taken';
  exception when check_violation then null; end;
end $$;

-- Finance (counts as staff) may add one too.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ begin
  insert into storage.objects (bucket_id, name)
    values ('packing-proof', current_setting('nx.bid') || '/eeeeeeee-1111-0000-0000-000000000001/0f0f0f0f-0000-4000-8000-000000000003.webp');
end $$;

-- The partner sees the photos but cannot add or remove them.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ declare n int; begin
  assert (select count(*) from storage.objects where bucket_id = 'packing-proof') = 2, 'partner sees both photos';
  begin
    insert into storage.objects (bucket_id, name)
      values ('packing-proof', current_setting('nx.bid') || '/eeeeeeee-1111-0000-0000-000000000001/0f0f0f0f-0000-4000-8000-000000000004.jpg');
    assert false, 'partner cannot add a photo';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'packing-proof';
  get diagnostics n = row_count;
  assert n = 0, 'partner cannot remove photos';
end $$;

-- Someone from another shop sees nothing and cannot add.
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'packing-proof') = 0, 'another shop sees no photos';
  begin
    insert into storage.objects (bucket_id, name)
      values ('packing-proof', current_setting('nx.bid') || '/eeeeeeee-1111-0000-0000-000000000001/0f0f0f0f-0000-4000-8000-000000000005.jpg');
    assert false, 'another shop cannot add a photo';
  exception when insufficient_privilege then null; end;
end $$;

-- Staff remove a photo (an old one, or when a new photo replaces it).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare n int; begin
  delete from storage.objects where bucket_id = 'packing-proof' and name like '%000000000003.webp';
  get diagnostics n = row_count;
  assert n = 1, 'staff removed one photo';
end $$;

reset role;
select 'packing photo checks passed';
