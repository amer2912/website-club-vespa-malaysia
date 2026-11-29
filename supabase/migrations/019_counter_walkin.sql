-- =====================================================================
-- Vespa Club Malaysia: 019 counter walk-in sales (paid by bank QR / cash)
-- For events where online payment is not possible on the day.
--   events.allow_walkin       turns the counter's Walk-in tab on for an event
--   event_walkin_sizes()      the sizes the Walk-in tab may offer (null when
--                             walk-in is off or this login cannot work the event)
--   event_walkin_sale()       records one paid walk-in sale: the buyer gets the
--                             next order number (e.g. ISD-0413, also the lucky
--                             draw number, continuing after online sales) and a
--                             ticket link with its own QR code
-- Who may sell: the event's counter staff and VCM editors (can_work_event).
-- Walk-in sales work even when online sales are closed (is_open = false).
-- The overall limit (max_orders) still applies.
-- Run AFTER 018. Safe to run again.
-- =====================================================================

alter table public.events add column if not exists allow_walkin boolean not null default false;

-- Italian Scooter Day 2026: walk-in on.
update public.events set allow_walkin = true where id = 'isd-2026';

create or replace function public.event_walkin_sizes(p_event text)
returns text[]
language sql stable security definer set search_path = public
as $$
  select array_remove(e.sizes, 'Custom') from public.events e
  where e.id = p_event and e.allow_walkin and public.can_work_event(e.id);
$$;

create or replace function public.event_walkin_sale(
  p_event text, p_name text, p_phone text, p_size text, p_method text, p_handover boolean default true)
returns table (order_no text, ticket_code text, full_name text, shirt_size text, amount_cents integer, handed_over boolean)
language plpgsql security definer set search_path = public
as $$
declare
  e public.events%rowtype;
  o public.event_orders%rowtype;
  v_me text := public.my_email();
  v_name text := upper(left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 120));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_size text := upper(btrim(coalesce(p_size, '')));
  v_method text := case when p_method = 'cash' then 'cash' else 'bank-qr' end;
begin
  select * into e from public.events where id = p_event;
  if not found then raise exception 'Event not found.' using errcode = 'P0001'; end if;
  if not e.allow_walkin then raise exception 'Walk-in sales are not turned on for this event.' using errcode = 'P0001'; end if;
  if not public.can_work_event(e.id) then
    raise exception 'This account cannot sell for this event.' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 then raise exception 'Please enter the buyer''s name.' using errcode = 'P0001'; end if;
  if v_phone !~ '^\+?[0-9]{8,15}$' then raise exception 'Please enter a valid phone number.' using errcode = 'P0001'; end if;
  if not (v_size = any (e.sizes)) or v_size = 'CUSTOM' then
    raise exception 'Please choose a size.' using errcode = 'P0001';
  end if;

  insert into public.event_orders (event_id, full_name, phone, email, moto_type, shirt_size, amount_cents, status,
                                   shirt_collected_at, shirt_collected_by)
  values (e.id, v_name, v_phone, 'walkin@vespaclubmalaysia.com', '-', v_size, e.price_cents, 'pending',
          case when p_handover then now() end, case when p_handover then v_me end)
  returning * into o;

  select * into o from public.event_mark_paid(o.id, 'walkin-' || v_method || ':' || v_me, e.price_cents);

  return query select o.order_no, o.ticket_code, o.full_name, o.shirt_size, o.amount_cents, o.shirt_collected_at is not null;
end;
$$;

revoke all on function public.event_walkin_sizes(text), public.event_walkin_sale(text, text, text, text, text, boolean)
  from public, anon;
grant execute on function public.event_walkin_sizes(text), public.event_walkin_sale(text, text, text, text, text, boolean)
  to authenticated;
