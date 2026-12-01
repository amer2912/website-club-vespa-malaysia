-- =====================================================================
-- Vespa Club Malaysia: 021 invoices and receipts
-- Run AFTER 020. Safe to run again.
--
-- invoice -> VCM-INV-<year>-<no>   status: pending = belum bayar,
--                                          completed = dibayar
-- receipt -> VCM-RES-<year>-<no>   always completed (money received)
--
-- Neither needs a signature. Each document has a private view link
-- (borang/lihat.html?code=<view_code>) that the AJK sends to the
-- customer to view and save the PDF.
-- Marking an invoice as paid can create its receipt at the same time.
-- =====================================================================

alter table public.documents add column if not exists view_code text unique
  default replace(gen_random_uuid()::text, '-', '');
update public.documents set view_code = replace(gen_random_uuid()::text, '-', '') where view_code is null;
alter table public.documents alter column view_code set not null;

alter table public.documents drop constraint if exists documents_doc_type_check;
alter table public.documents add constraint documents_doc_type_check
  check (doc_type in ('payment_voucher', 'invoice', 'receipt'));

create or replace function public.doc_prefix(p_type text)
returns text
language sql immutable
as $$
  select case p_type when 'payment_voucher' then 'VCM-PV'
                     when 'invoice'         then 'VCM-INV'
                     when 'receipt'         then 'VCM-RES' end;
$$;

-- Numbers already used on paper in 2026: VCM-INV-2026-001 (Clikcomm) and
-- VCM-RES-2026-001 (merchandise). The system continues from 002.
insert into public.document_counters (prefix, year, last) values ('VCM-INV', 2026, 1), ('VCM-RES', 2026, 1)
on conflict (prefix, year) do update set last = greatest(public.document_counters.last, excluded.last);

-- Lines for invoices and receipts: { description, qty, unit_cents, amount_cents }.
-- amount_cents is recalculated here (qty x unit). Free items (unit 0) are allowed.
create or replace function public.doc_clean_lines(p_items jsonb)
returns jsonb
language plpgsql immutable
as $$
declare
  v_item jsonb;
  v_out  jsonb := '[]'::jsonb;
  v_qty  integer;
  v_unit bigint;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Add 1 to 30 items';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if btrim(coalesce(v_item ->> 'description', '')) = '' then raise exception 'Every item needs a description'; end if;
    if coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,5}$' or (v_item ->> 'qty')::integer < 1 then raise exception 'Every item needs a quantity of 1 or more'; end if;
    if coalesce(v_item ->> 'unit_cents', '') !~ '^[0-9]{1,9}$' then raise exception 'Every item needs a valid unit price'; end if;
    v_qty := (v_item ->> 'qty')::integer;
    v_unit := (v_item ->> 'unit_cents')::bigint;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'description', left(btrim(v_item ->> 'description'), 300), 'qty', v_qty,
      'unit_cents', v_unit, 'amount_cents', v_qty * v_unit));
  end loop;
  return v_out;
end;
$$;

-- Replaces the 020 version: adds invoices and receipts (no signers).
create or replace function public.admin_doc_create(p_type text, p_title text, p_data jsonb, p_signers jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id     uuid;
  v_total  bigint := 0;
  v_item   jsonb;
  v_s      jsonb;
  v_pos    smallint := 0;
  v_data   jsonb := p_data;
  v_status text := 'pending';
begin
  if not public.is_admin() then raise exception 'Only AJK editors can create documents'; end if;
  if public.doc_prefix(p_type) is null then raise exception 'Unknown document type'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Form data is missing'; end if;
  if pg_column_size(p_data) > 20000 then raise exception 'Form is too long'; end if;
  p_signers := coalesce(p_signers, '[]'::jsonb);
  if jsonb_typeof(p_signers) is distinct from 'array' or jsonb_array_length(p_signers) > 4 then
    raise exception 'Up to 4 people can sign';
  end if;

  if p_type = 'payment_voucher' then
    if jsonb_array_length(p_signers) < 1 then raise exception 'Add at least 1 person to sign'; end if;
    if btrim(coalesce(p_data ->> 'payee_name', '')) = '' then raise exception 'Payee name is required'; end if;
    if jsonb_typeof(p_data -> 'items') is distinct from 'array' or jsonb_array_length(p_data -> 'items') not between 1 and 20 then
      raise exception 'Add 1 to 20 items';
    end if;
    for v_item in select * from jsonb_array_elements(p_data -> 'items') loop
      if btrim(coalesce(v_item ->> 'description', '')) = '' then raise exception 'Every item needs a description'; end if;
      if coalesce(v_item ->> 'amount_cents', '') !~ '^[0-9]{1,9}$' then raise exception 'Every item needs a valid amount'; end if;
      v_total := v_total + (v_item ->> 'amount_cents')::bigint;
    end loop;
  else
    if jsonb_array_length(p_signers) > 0 then raise exception 'Invoices and receipts are not signed'; end if;
    if p_type = 'invoice' and btrim(coalesce(p_data ->> 'bill_to_name', '')) = '' then raise exception 'Bill-to name is required'; end if;
    if p_type = 'receipt' and btrim(coalesce(p_data ->> 'received_from', '')) = '' then raise exception 'Received-from name is required'; end if;
    if p_type = 'invoice' and coalesce(p_data ->> 'due_on', '') <> '' and (p_data ->> 'due_on') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Due date is not valid'; end if;
    v_data := jsonb_set(p_data, '{items}', public.doc_clean_lines(p_data -> 'items'));
    select coalesce(sum((i ->> 'amount_cents')::bigint), 0) into v_total from jsonb_array_elements(v_data -> 'items') i;
    if p_type = 'receipt' then v_status := 'completed'; end if;
  end if;
  if v_total <= 0 or v_total > 100000000 then raise exception 'Total must be between RM0.01 and RM1,000,000'; end if;

  insert into public.documents (doc_type, doc_no, title, data, total_cents, created_by, status, completed_at)
  values (p_type, public.doc_next_no(p_type), btrim(p_title), v_data, v_total, auth.jwt() ->> 'email',
          v_status, case when v_status = 'completed' then now() end)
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

-- Mark an invoice as paid; optionally create its receipt. Returns the receipt id (or null).
create or replace function public.admin_invoice_paid(p_id uuid, p_paid_on date, p_method text, p_ref text, p_make_receipt boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_inv public.documents%rowtype;
  v_rid uuid;
  v_rno text;
begin
  if not public.is_admin() then raise exception 'Only AJK editors can record payments'; end if;
  select * into v_inv from public.documents where id = p_id and doc_type = 'invoice' for update;
  if not found then raise exception 'Invoice not found'; end if;
  if v_inv.status <> 'pending' then raise exception 'Invoice is already paid or cancelled'; end if;
  if coalesce(p_method, '') not in ('transfer', 'cash', 'cheque', 'fpx') then raise exception 'Choose a payment method'; end if;

  if p_make_receipt then
    insert into public.documents (doc_type, doc_no, title, data, total_cents, created_by, status, completed_at)
    values ('receipt', public.doc_next_no('receipt'), 'Bayaran ' || v_inv.doc_no,
            jsonb_build_object(
              'received_from', v_inv.data ->> 'bill_to_name', 'attn', v_inv.data ->> 'attn',
              'phone', v_inv.data ->> 'phone', 'email', v_inv.data ->> 'email',
              'subject', coalesce(v_inv.data ->> 'subject', 'Bayaran invois ' || v_inv.doc_no),
              'items', v_inv.data -> 'items', 'invoice_no', v_inv.doc_no,
              'method', p_method, 'paid_on', p_paid_on, 'payment_ref', nullif(btrim(coalesce(p_ref, '')), '')),
            v_inv.total_cents, auth.jwt() ->> 'email', 'completed', now())
    returning id, doc_no into v_rid, v_rno;
  end if;

  update public.documents
     set status = 'completed', completed_at = now(),
         data = data || jsonb_strip_nulls(jsonb_build_object(
                  'paid_on', p_paid_on, 'paid_method', p_method,
                  'paid_ref', nullif(btrim(coalesce(p_ref, '')), ''), 'receipt_no', v_rno))
   where id = p_id;
  return v_rid;
end;
$$;

-- Public: an invoice or receipt by its private view link.
create or replace function public.doc_public(p_code text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select public.doc_json(d.id)
  from public.documents d
  where coalesce(p_code, '') ~* '^[0-9a-f]{32}$' and d.view_code = lower(btrim(p_code))
    and d.doc_type in ('invoice', 'receipt');
$$;

revoke all on function public.doc_clean_lines(jsonb) from public, anon, authenticated;
revoke all on function public.admin_invoice_paid(uuid, date, text, text, boolean), public.doc_public(text) from public;
grant execute on function public.admin_invoice_paid(uuid, date, text, text, boolean) to authenticated;
grant execute on function public.doc_public(text) to anon, authenticated;
