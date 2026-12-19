-- =====================================================================
-- Vespa Club Malaysia: 027 walk-in sales for registration-only events
-- and walk-in member price
--   * event_walkin_sale(): the size is matched case-insensitively against
--     the event's sizes (registration-only events use "Entry"); for an
--     "Entry" sale, "handed over now" means CHECKED IN now (no item);
--     new p_member: charge the event's member price (staff check the
--     member card at the counter).
--   * event_walkin_info(): sizes and prices for the counter's Walk-in tab.
--   * Vespa Meet & Gathering 2026: walk-in on (for the event day).
-- Run AFTER 026. Safe to run again.
-- =====================================================================

update public.events set allow_walkin = true where id = 'vespa-gathering-2026';

create or replace function public.event_walkin_info(p_event text)
returns table (sizes text[], price_cents integer, member_price_cents integer)
language sql stable security definer set search_path = public
as $$
  select array_remove(e.sizes, 'Custom'), e.price_cents, e.member_price_cents
  from public.events e
  where e.id = p_event and e.allow_walkin and public.can_work_event(e.id);
$$;

drop function if exists public.event_walkin_sale(text, text, text, text, text, boolean);
create or replace function public.event_walkin_sale(
  p_event text, p_name text, p_phone text, p_size text, p_method text,
  p_handover boolean default true, p_member boolean default false)
returns table (order_no text, ticket_code text, full_name text, shirt_size text, amount_cents integer, handed_over boolean)
language plpgsql security definer set search_path = public
as $$
declare
  e public.events%rowtype;
  o public.event_orders%rowtype;
  v_me text := public.my_email();
  v_name text := upper(left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 120));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_size text;
  v_entry boolean;
  v_amount integer;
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
  select s into v_size from unnest(e.sizes) s
   where upper(s) = upper(btrim(coalesce(p_size, ''))) and s <> 'Custom' limit 1;
  if v_size is null then raise exception 'Please choose a size.' using errcode = 'P0001'; end if;
  v_entry := v_size = 'Entry';
  v_amount := case when p_member and e.member_price_cents is not null then e.member_price_cents else e.price_cents end;

  insert into public.event_orders (event_id, full_name, phone, email, moto_type, shirt_size, amount_cents, status,
                                   shirt_collected_at, shirt_collected_by)
  values (e.id, v_name, v_phone, 'walkin@vespaclubmalaysia.com', '-', v_size, v_amount, 'pending',
          case when p_handover and not v_entry then now() end, case when p_handover and not v_entry then v_me end)
  returning * into o;

  select * into o from public.event_mark_paid(o.id,
    'walkin-' || v_method || case when p_member and e.member_price_cents is not null then '-member' else '' end || ':' || v_me,
    v_amount);

  if p_handover and v_entry then
    update public.event_orders set checked_in_at = now(), checked_in_by = v_me where id = o.id returning * into o;
  end if;

  return query select o.order_no, o.ticket_code, o.full_name, o.shirt_size, o.amount_cents,
                      (o.shirt_collected_at is not null or (v_entry and o.checked_in_at is not null));
end;
$$;

revoke all on function public.event_walkin_info(text), public.event_walkin_sale(text, text, text, text, text, boolean, boolean)
  from public, anon;
grant execute on function public.event_walkin_info(text), public.event_walkin_sale(text, text, text, text, text, boolean, boolean)
  to authenticated;
