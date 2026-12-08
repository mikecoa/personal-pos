-- Owner resets one location's sales data; tablets can't bring deleted records back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'owner@t.test', 'authenticated', 'authenticated'),
  ('c0000000-0000-0000-0000-00000000000c', 'admin@t.test', 'authenticated', 'authenticated');
insert into public.accounts (id, name, owner_id) values ('a1000000-0000-0000-0000-000000000000', 'Account A', 'a0000000-0000-0000-0000-00000000000a');
insert into public.members (account_id, user_id, role) values
  ('a1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-00000000000a', 'owner'),
  ('a1000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-00000000000c', 'admin');
insert into public.locations (id, account_id, name) values
  ('a1100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000000', 'Kopitiam Pusat'),
  ('a1100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'Kopitiam Dua');
insert into public.member_locations (account_id, user_id, location_id) values
  ('a1000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-00000000000c', 'a1100000-0000-0000-0000-000000000001');
insert into public.location_settings (location_id, account_id) values
  ('a1100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000000'),
  ('a1100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000')
  on conflict do nothing;
insert into public.devices (id, account_id, location_id, name, receipt_prefix, registered_by) values
  ('de000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000000', 'a1100000-0000-0000-0000-000000000001', 'T1', 'A1', 'a0000000-0000-0000-0000-00000000000a'),
  ('de000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'a1100000-0000-0000-0000-000000000002', 'T2', 'A1', 'a0000000-0000-0000-0000-00000000000a');

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.shift(p_id text, p_opened timestamptz) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'status', 'open', 'version', 1, 'opened_at', p_opened, 'starting_cash', 500000,
    'movements', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'kind', 'in', 'amount', 1000, 'description', 'Coins', 'moved_at', p_opened)));
$$;
create function pg_temp.sale(p_id text, p_status text, p_shift text, p_opened timestamptz) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'number', 'A1-' || right(p_id, 6), 'status', p_status, 'version', 1, 'shift_id', p_shift,
    'opened_at', p_opened, 'completed_at', case when p_status = 'completed' then p_opened end, 'total', 8000, 'paid', 8000,
    'lines', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'item_name', 'Water', 'unit_price', 8000, 'qty', 1, 'line_total', 8000)),
    'payments', case when p_status = 'completed' then jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'method_name', 'Cash', 'kind', 'cash', 'amount', 8000, 'paid_at', p_opened)) else '[]' end);
$$;

set local role authenticated;
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');

-- Data at both locations: a shift with cash in, a paid sale with a refund and an open bill at
-- "Kopitiam Pusat"; one paid sale at "Kopitiam Dua".
select public.upsert_shift('de000000-0000-0000-0000-000000000001', pg_temp.shift('5f000000-0000-0000-0000-000000000001', '2026-11-23T06:00:00Z'));
select public.upsert_order('de000000-0000-0000-0000-000000000001', pg_temp.sale('0d000000-0000-0000-0000-000000000001', 'completed', '5f000000-0000-0000-0000-000000000001', '2026-11-23T09:00:00Z'));
select public.upsert_order('de000000-0000-0000-0000-000000000001', pg_temp.sale('0d000000-0000-0000-0000-000000000002', 'open', '5f000000-0000-0000-0000-000000000001', '2026-11-23T10:00:00Z'));
select public.submit_refund('de000000-0000-0000-0000-000000000001', jsonb_build_object('id', '4f000000-0000-0000-0000-000000000001',
  'order_id', '0d000000-0000-0000-0000-000000000001', 'reason', 'Spilled', 'method_name', 'Cash', 'kind', 'cash', 'amount', 8000,
  'refunded_at', '2026-11-23T11:00:00Z', 'lines', '[]'::jsonb));
select public.upsert_order('de000000-0000-0000-0000-000000000002', pg_temp.sale('0d000000-0000-0000-0000-000000000009', 'completed', null, '2026-11-23T09:00:00Z'));

select is((public.sales_reset_preview('a1100000-0000-0000-0000-000000000001')->>'completed')::int, 1, 'preview counts paid sales');
select is((public.sales_reset_preview('a1100000-0000-0000-0000-000000000001')->>'open')::int, 1, 'preview counts open bills');
select is((public.sales_reset_preview('a1100000-0000-0000-0000-000000000001')->>'shifts')::int, 1, 'preview counts shifts');

-- Only the owner, and only with the location's name typed.
select pg_temp.act_as('c0000000-0000-0000-0000-00000000000c');
select throws_ok($$ select public.sales_reset_preview('a1100000-0000-0000-0000-000000000001') $$, '42501', null, 'an admin cannot see the reset preview');
select throws_ok($$ select public.reset_location_sales('a1100000-0000-0000-0000-000000000001', 'Kopitiam Pusat') $$, '42501', null, 'an admin cannot reset');
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.reset_location_sales('a1100000-0000-0000-0000-000000000001', 'Kopitiam Dua') $$, '22023', null, 'the wrong location name is refused');
select throws_ok($$ select public.reset_location_sales('a1100000-0000-0000-0000-000000000001', '') $$, '22023', null, 'an empty confirmation is refused');
select is((select count(*)::int from public.orders where location_id = 'a1100000-0000-0000-0000-000000000001'), 2, 'nothing deleted by refused resets');

select is((public.reset_location_sales('a1100000-0000-0000-0000-000000000001', '  kopitiam pusat ')->>'orders')::int, 2,
  'owner resets (name typed in any case) and both bills are deleted');
select is((select count(*)::int from public.orders where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no bills left');
select is((select count(*)::int from public.order_lines where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no bill lines left');
select is((select count(*)::int from public.payments where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no payments left');
select is((select count(*)::int from public.refunds where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no refunds left');
select is((select count(*)::int from public.shifts where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no shifts left');
select is((select count(*)::int from public.cash_movements where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'no cash in/out left');
select is((select count(*)::int from public.orders where location_id = 'a1100000-0000-0000-0000-000000000002'), 1, 'the other location keeps its sales');
select isnt((public.pos_sync('de000000-0000-0000-0000-000000000001')->>'sales_reset_at'), null, 'tablets see when the reset happened');

-- A tablet that was offline uploads old records: accepted, flagged, not stored.
select is(public.upsert_order('de000000-0000-0000-0000-000000000001', pg_temp.sale('0d000000-0000-0000-0000-000000000003', 'completed', null, '2026-11-23T12:00:00Z'))->>'reset', 'true',
  'an old sale is answered with reset');
select is(public.upsert_shift('de000000-0000-0000-0000-000000000001', pg_temp.shift('5f000000-0000-0000-0000-000000000002', '2026-11-23T06:00:00Z'))->>'reset', 'true',
  'an old shift is answered with reset');
select is((select count(*)::int from public.orders where location_id = 'a1100000-0000-0000-0000-000000000001')
  + (select count(*)::int from public.shifts where location_id = 'a1100000-0000-0000-0000-000000000001'), 0, 'old uploads are not stored');

-- Selling after the reset works as normal.
select is(public.upsert_order('de000000-0000-0000-0000-000000000001', pg_temp.sale('0d000000-0000-0000-0000-000000000004', 'completed', null, now() + interval '1 minute'))->>'status', 'saved',
  'a new sale after the reset is saved');
select is((select count(*)::int from public.orders where location_id = 'a1100000-0000-0000-0000-000000000001'), 1, 'and stored');

select * from finish();
rollback;
