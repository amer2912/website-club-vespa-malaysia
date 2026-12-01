-- =====================================================================
-- Vespa Club Malaysia: 020 documents to sign (payment vouchers first)
-- Run AFTER 007. Safe to run again.
--
-- An AJK editor fills in a document (e.g. a payment voucher) on
-- ahli/borang.html. Each person who must sign (checker, recipient) gets
-- their own secret link: borang/tandatangan.html?code=<32 hex>.
-- Opening the link shows the document and a signature pad; no login is
-- needed, the secret code is the key (same idea as event tickets).
--
-- Built to hold other forms later: doc_type + data (jsonb) + signers.
--   payment_voucher  -> VCM-PV-<year>-<no>
-- To add a new form type later, add it to doc_prefix() and the
-- doc_type check below, then build its form on the website.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.documents (
  id            uuid primary key default gen_random_uuid(),
  doc_type      text not null,
  doc_no        text not null unique,
  title         text not null check (char_length(title) between 1 and 200),
  data          jsonb not null default '{}'::jsonb,
  total_cents   integer not null default 0 check (total_cents >= 0),
  status        text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  created_by    text,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz,
  cancelled_at  timestamptz,
  cancel_reason text check (char_length(cancel_reason) <= 300)
);
alter table public.documents drop constraint if exists documents_doc_type_check;
alter table public.documents add constraint documents_doc_type_check check (doc_type in ('payment_voucher'));
create index if not exists documents_created_idx on public.documents (created_at desc);

create table if not exists public.document_signers (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents (id) on delete cascade,
  position     smallint not null default 1,
  role         text not null check (role in ('checker', 'recipient', 'maker', 'witness')),
  label        text not null check (char_length(label) between 1 and 80),   -- e.g. "Disemak & diluluskan oleh"
  name         text check (char_length(name) <= 120),                       -- expected signer (typed by AJK)
  title        text check (char_length(title) <= 80),                       -- e.g. "Pengerusi"
  phone        text check (char_length(phone) <= 25),                       -- for the WhatsApp button
  code         text not null unique default replace(gen_random_uuid()::text, '-', ''),
  signed_name  text check (char_length(signed_name) <= 120),
  signed_ic    text check (char_length(signed_ic) <= 20),
  signature    text check (char_length(signature) <= 400000),               -- PNG data URL
  signed_at    timestamptz,
  unique (document_id, role)
);
create index if not exists document_signers_doc_idx on public.document_signers (document_id);

-- Running numbers per prefix and year: VCM-PV-2026-001, -002, ...
create table if not exists public.document_counters (
  prefix text not null,
  year   integer not null,
  last   integer not null default 0,
  primary key (prefix, year)
);

alter table public.documents         enable row level security;
alter table public.document_signers  enable row level security;
alter table public.document_counters enable row level security;

-- AJK (editor or viewer) may read; every change goes through the functions below.
drop policy if exists documents_staff_select on public.documents;
create policy documents_staff_select on public.documents
  for select to authenticated using (public.is_staff());
drop policy if exists document_signers_staff_select on public.document_signers;
create policy document_signers_staff_select on public.document_signers
  for select to authenticated using (public.is_staff());

revoke all on public.documents, public.document_signers, public.document_counters from anon;
revoke insert, update, delete on public.documents, public.document_signers, public.document_counters from authenticated;
grant select on public.documents, public.document_signers to authenticated;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.doc_prefix(p_type text)
returns text
language sql immutable
as $$
  select case p_type when 'payment_voucher' then 'VCM-PV' end;
$$;

create or replace function public.doc_next_no(p_type text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_prefix text := public.doc_prefix(p_type);
  v_year   integer := extract(year from (now() at time zone 'Asia/Kuala_Lumpur'))::integer;
  v_no     integer;
begin
  if v_prefix is null then raise exception 'Unknown document type'; end if;
  insert into public.document_counters (prefix, year, last) values (v_prefix, v_year, 1)
  on conflict (prefix, year) do update set last = public.document_counters.last + 1
  returning last into v_no;
  return v_prefix || '-' || v_year || '-' || lpad(v_no::text, 3, '0');
end;
$$;

-- The document as a signer (or AJK) sees it. Signatures are included so the
-- finished voucher can be printed from any signer's link.
create or replace function public.doc_json(p_doc uuid, p_me uuid default null)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'doc_no', d.doc_no, 'doc_type', d.doc_type, 'title', d.title, 'data', d.data,
    'total_cents', d.total_cents, 'status', d.status, 'created_at', d.created_at,
    'completed_at', d.completed_at, 'cancelled_at', d.cancelled_at, 'cancel_reason', d.cancel_reason,
    'me', (select jsonb_build_object('role', s.role, 'label', s.label, 'name', s.name, 'title', s.title,
                                     'signed_at', s.signed_at, 'signed_name', s.signed_name)
           from public.document_signers s where s.id = p_me),
    'signers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'role', s.role, 'label', s.label, 'name', s.name, 'title', s.title,
               'signed_name', s.signed_name, 'signed_ic', s.signed_ic,
               'signature', s.signature, 'signed_at', s.signed_at) order by s.position)
      from public.document_signers s where s.document_id = d.id), '[]'::jsonb)
  )
  from public.documents d where d.id = p_doc;
$$;
revoke all on function public.doc_json(uuid, uuid), public.doc_next_no(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- AJK editors: create and cancel
-- ---------------------------------------------------------------------
-- p_data for payment_voucher:
--   { payee_name, payee_ic, payee_phone, payee_bank, payee_account,
--     program, purpose, items: [{ description, amount_cents }],
--     method ('transfer'|'cash'|'cheque'), paid_on (YYYY-MM-DD), payment_ref, notes }
-- p_signers: [{ role, label, name, title, phone }]
create or replace function public.admin_doc_create(p_type text, p_title text, p_data jsonb, p_signers jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id    uuid;
  v_total bigint := 0;
  v_item  jsonb;
  v_s     jsonb;
  v_pos   smallint := 0;
begin
  if not public.is_admin() then raise exception 'Only AJK editors can create documents'; end if;
  if public.doc_prefix(p_type) is null then raise exception 'Unknown document type'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Form data is missing'; end if;
  if pg_column_size(p_data) > 20000 then raise exception 'Form is too long'; end if;
  if jsonb_typeof(p_signers) is distinct from 'array' or jsonb_array_length(p_signers) not between 1 and 4 then
    raise exception 'Add 1 to 4 people to sign';
  end if;

  if p_type = 'payment_voucher' then
    if btrim(coalesce(p_data ->> 'payee_name', '')) = '' then raise exception 'Payee name is required'; end if;
    if jsonb_typeof(p_data -> 'items') is distinct from 'array' or jsonb_array_length(p_data -> 'items') not between 1 and 20 then
      raise exception 'Add 1 to 20 items';
    end if;
    for v_item in select * from jsonb_array_elements(p_data -> 'items') loop
      if btrim(coalesce(v_item ->> 'description', '')) = '' then raise exception 'Every item needs a description'; end if;
      if (v_item ->> 'amount_cents') !~ '^[0-9]{1,9}$' then raise exception 'Every item needs a valid amount'; end if;
      v_total := v_total + (v_item ->> 'amount_cents')::bigint;
    end loop;
    if v_total <= 0 or v_total > 100000000 then raise exception 'Total must be between RM0.01 and RM1,000,000'; end if;
  end if;

  insert into public.documents (doc_type, doc_no, title, data, total_cents, created_by)
  values (p_type, public.doc_next_no(p_type), btrim(p_title), p_data, v_total, auth.jwt() ->> 'email')
  returning id into v_id;

  for v_s in select * from jsonb_array_elements(p_signers) loop
    v_pos := v_pos + 1;
    insert into public.document_signers (document_id, position, role, label, name, title, phone)
    values (v_id, v_pos, v_s ->> 'role', btrim(v_s ->> 'label'),
            nullif(btrim(coalesce(v_s ->> 'name', '')), ''),
            nullif(btrim(coalesce(v_s ->> 'title', '')), ''),
            nullif(btrim(coalesce(v_s ->> 'phone', '')), ''));
  end loop;
  return v_id;
end;
$$;

create or replace function public.admin_doc_cancel(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only AJK editors can cancel documents'; end if;
  update public.documents
     set status = 'cancelled', cancelled_at = now(), cancel_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_id and status <> 'cancelled';
  if not found then raise exception 'Document not found or already cancelled'; end if;
end;
$$;

-- AJK: the full document with signatures, for the print view.
create or replace function public.admin_doc_view(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_staff() then raise exception 'AJK only'; end if;
  return public.doc_json(p_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Public (secret link): view and sign
-- ---------------------------------------------------------------------
create or replace function public.doc_for_signer(p_code text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select public.doc_json(s.document_id, s.id)
  from public.document_signers s
  where coalesce(p_code, '') ~* '^[0-9a-f]{32}$' and s.code = lower(btrim(p_code));
$$;

create or replace function public.doc_sign(p_code text, p_name text, p_ic text, p_signature text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_s public.document_signers%rowtype;
  v_status text;
begin
  if coalesce(p_code, '') !~* '^[0-9a-f]{32}$' then raise exception 'Link is not valid'; end if;
  select * into v_s from public.document_signers where code = lower(btrim(p_code)) for update;
  if not found then raise exception 'Link is not valid'; end if;
  select status into v_status from public.documents where id = v_s.document_id for update;
  if v_status = 'cancelled' then raise exception 'This document was cancelled'; end if;
  if v_s.signed_at is not null then raise exception 'Already signed'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 120 then raise exception 'Please type your full name'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$'
     or char_length(p_signature) not between 2000 and 400000 then
    raise exception 'Please draw your signature';
  end if;

  update public.document_signers
     set signed_name = btrim(p_name),
         signed_ic   = nullif(left(btrim(coalesce(p_ic, '')), 20), ''),
         signature   = p_signature,
         signed_at   = now()
   where id = v_s.id;

  if not exists (select 1 from public.document_signers where document_id = v_s.document_id and signed_at is null) then
    update public.documents set status = 'completed', completed_at = now() where id = v_s.document_id;
  end if;
  return public.doc_json(v_s.document_id, v_s.id);
end;
$$;

revoke all on function public.admin_doc_create(text, text, jsonb, jsonb), public.admin_doc_cancel(uuid, text),
  public.admin_doc_view(uuid), public.doc_for_signer(text), public.doc_sign(text, text, text, text) from public;
grant execute on function public.admin_doc_create(text, text, jsonb, jsonb), public.admin_doc_cancel(uuid, text),
  public.admin_doc_view(uuid) to authenticated;
grant execute on function public.doc_for_signer(text), public.doc_sign(text, text, text, text) to anon, authenticated;
