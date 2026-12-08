-- Reset a location's sales data (owner only).
--
-- Deletes every bill (open, completed and cancelled, with their lines, discounts, payments and
-- voids), every refund, every shift and every cash in/out at one location, and records when it
-- happened in location_settings.sales_reset_at. The menu, stock levels, staff, tables, customers
-- and settings are not touched.
--
-- Tablets learn the reset time from pos_sync (every sync) and the catalog, then delete their own
-- copies of anything from before it and restart their receipt numbers. Until they do, uploads of
-- records from before the reset are accepted and dropped, so a tablet that was offline can never
-- bring deleted sales back.

alter table public.location_settings add column if not exists sales_reset_at timestamptz;

create or replace function public.reset_location_sales(p_location uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_loc      public.locations;
  v_orders   int;
  v_refunds  int;
  v_shifts   int;
  v_at       timestamptz := now();
begin
  select * into v_loc from public.locations where id = p_location;
  if v_loc.id is null or app.location_role(p_location) is distinct from 'owner' then
    raise exception 'only the owner can reset sales data' using errcode = '42501';
  end if;
  -- Typed confirmation, so a stray click or a wrong location can't wipe anything.
  if lower(btrim(coalesce(p_confirm, ''))) <> lower(btrim(v_loc.name)) then
    raise exception 'type the location name to confirm' using errcode = '22023';
  end if;

  -- Refunds point at sales, sales point at shifts: delete in that order.
  delete from public.refunds where location_id = p_location;           -- refund_lines cascade
  get diagnostics v_refunds = row_count;
  delete from public.orders where location_id = p_location;            -- lines, discounts, payments, voids cascade
  get diagnostics v_orders = row_count;
  delete from public.shifts where location_id = p_location;            -- cash_movements cascade
  get diagnostics v_shifts = row_count;

  update public.location_settings set sales_reset_at = v_at where location_id = p_location;

  return jsonb_build_object('orders', v_orders, 'refunds', v_refunds, 'shifts', v_shifts, 'reset_at', v_at);
end $$;
revoke execute on function public.reset_location_sales(uuid, text) from public, anon;
grant execute on function public.reset_location_sales(uuid, text) to authenticated;

-- What the reset page shows before the owner confirms.
create or replace function public.sales_reset_preview(p_location uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if app.location_role(p_location) is distinct from 'owner' then
    raise exception 'only the owner can reset sales data' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'completed', (select count(*) from public.orders where location_id = p_location and status = 'completed'),
    'open', (select count(*) from public.orders where location_id = p_location and status = 'open'),
    'cancelled', (select count(*) from public.orders where location_id = p_location and status = 'cancelled'),
    'refunds', (select count(*) from public.refunds where location_id = p_location),
    'shifts', (select count(*) from public.shifts where location_id = p_location),
    'open_shifts', (select count(*) from public.shifts where location_id = p_location and status = 'open'),
    'reset_at', (select sales_reset_at from public.location_settings where location_id = p_location));
end $$;
revoke execute on function public.sales_reset_preview(uuid) from public, anon;
grant execute on function public.sales_reset_preview(uuid) to authenticated;

-- One call per sync for tablets: the open bills (as pos_open_orders) plus the last reset time.
-- pos_open_orders stays for older app versions.
create or replace function public.pos_sync(p_device uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_loc uuid;
begin
  select location_id into v_loc from public.devices where id = p_device and revoked_at is null;
  if v_loc is null or app.location_role(v_loc) is null then
    raise exception 'device not registered or not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'open_orders', coalesce((select jsonb_agg(app.order_doc(o.id) order by o.opened_at)
                             from public.orders o where o.location_id = v_loc and o.status = 'open'), '[]'),
    'sales_reset_at', (select sales_reset_at from public.location_settings where location_id = v_loc));
end $$;
revoke execute on function public.pos_sync(uuid) from public, anon;
grant execute on function public.pos_sync(uuid) to authenticated;

-- Uploads of records from before a reset: report them saved (older app versions then stop
-- retrying) with reset = true, and store nothing.
select app.patch_function('public.upsert_order(uuid, jsonb)',
  '  select * into v_existing from public.orders where id = v_id for update;',
  '  if (p->>''opened_at'')::timestamptz < (select s.sales_reset_at from public.location_settings s where s.location_id = v_dev.location_id) then
    return jsonb_build_object(''status'', ''saved'', ''reset'', true);
  end if;
  select * into v_existing from public.orders where id = v_id for update;');

select app.patch_function('public.upsert_shift(uuid, jsonb)',
  '  select * into v_existing from public.shifts where id = v_id for update;',
  '  if (p->>''opened_at'')::timestamptz < (select s.sales_reset_at from public.location_settings s where s.location_id = v_dev.location_id) then
    return jsonb_build_object(''status'', ''saved'', ''reset'', true);
  end if;
  select * into v_existing from public.shifts where id = v_id for update;');

select app.patch_function('public.submit_refund(uuid, jsonb)',
  '  if exists (select 1 from public.refunds where id = v_id) then',
  '  if (p->>''refunded_at'')::timestamptz < (select s.sales_reset_at from public.location_settings s where s.location_id = v_dev.location_id) then
    return jsonb_build_object(''status'', ''saved'', ''reset'', true);
  end if;
  if exists (select 1 from public.refunds where id = v_id) then');
