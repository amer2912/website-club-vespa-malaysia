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
