-- =====================================================================
-- Vespa Club Malaysia: 025 event tickets paid through CHIP (CHIP Collect)
-- Adds 'chip' as a third choice for events.payment_gateway and
-- event_orders.provider (after 024). event-checkout creates a CHIP
-- purchase for events set to chip; event-callback confirms it with
-- GET /purchases/{id}/ on the CHIP API.
-- Needs the Edge Function secrets CHIP_SECRET_KEY and CHIP_BRAND_ID.
-- No event is switched here. To move an event to CHIP after the secrets
-- are set and the new functions are deployed:
--   update public.events set payment_gateway = 'chip' where id = '<event id>';
-- Safe to run again.
-- =====================================================================

alter table public.events drop constraint if exists events_payment_gateway_check;
alter table public.events add constraint events_payment_gateway_check check (payment_gateway in ('toyyibpay', 'billplz', 'chip'));

alter table public.event_orders drop constraint if exists event_orders_provider_check;
alter table public.event_orders add constraint event_orders_provider_check check (provider is null or provider in ('toyyibpay', 'billplz', 'chip'));

-- The public event view treated an event as open only when ToyyibPay was set
-- up. Billplz and CHIP events do not need ToyyibPay details, so the check now
-- depends on the event's gateway (same columns and output as before, from 009).
create or replace function public.event_public(p_event text)
returns table (id text, title text, subtitle text, venue text, event_date date, sales_close_at timestamptz,
               price_cents integer, sizes text[], sold_out_sizes text[], moto_types text[],
               organizer_name text, organizer_contact text, open boolean, closed_reason text, interest_options text[])
language sql stable security definer set search_path = public
as $$
  select e.id, e.title, e.subtitle, e.venue, e.event_date, e.sales_close_at, e.price_cents, e.sizes,
         coalesce((select array_agg(l.size) from public.event_sizes_left(e.id) l where l.sold_out), '{}'),
         e.moto_types, e.organizer_name, e.organizer_contact,
         e.is_open and now() < e.sales_close_at
           and (e.payment_gateway <> 'toyyibpay' or (e.toyyibpay_secret_name is not null and e.toyyibpay_category_code is not null)),
         case when not e.is_open then 'Sales are closed.'
              when now() >= e.sales_close_at then 'Sales closed on ' || to_char(e.sales_close_at at time zone 'Asia/Kuala_Lumpur', 'DD Mon YYYY') || '.'
              when e.payment_gateway = 'toyyibpay' and (e.toyyibpay_secret_name is null or e.toyyibpay_category_code is null) then 'Ticket sales open soon.'
         end,
         e.interest_options
  from public.events e
  where e.id = p_event;
$$;
revoke all on function public.event_public(text) from public;
grant execute on function public.event_public(text) to anon, authenticated;
