-- =====================================================================
-- Vespa Club Malaysia: 024 event tickets paid through Billplz
--   events.payment_gateway   toyyibpay (default) or billplz, per event
--   event_orders.provider    which gateway the order's bill was made with
-- event-checkout makes a Billplz bill for events set to billplz (into the
-- collection in BILLPLZ_EVENT_COLLECTION_ID, or BILLPLZ_COLLECTION_ID when
-- that is not set); event-callback confirms it with the Billplz API.
-- Events set to toyyibpay work exactly as before.
-- Run BEFORE deploying the new event-checkout and event-callback.
-- Safe to run again.
-- =====================================================================

alter table public.events add column if not exists payment_gateway text not null default 'toyyibpay';
alter table public.events drop constraint if exists events_payment_gateway_check;
alter table public.events add constraint events_payment_gateway_check check (payment_gateway in ('toyyibpay', 'billplz'));

alter table public.event_orders add column if not exists provider text;
alter table public.event_orders drop constraint if exists event_orders_provider_check;
alter table public.event_orders add constraint event_orders_provider_check check (provider is null or provider in ('toyyibpay', 'billplz'));

-- Vespa Meet & Gathering 2026 is paid through Billplz.
update public.events set payment_gateway = 'billplz' where id = 'vespa-gathering-2026';
