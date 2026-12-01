-- =====================================================================
-- Vespa Club Malaysia: 022 platform agreements for outside organisers
-- Run AFTER 021. Safe to run again.
--
-- agreement -> VCM-AGR-<year>-<no>
-- An outside organiser (club, company) uses the VCM website to sell
-- tickets / event T-shirts. Money is collected into VCM's account and
-- paid out to the organiser after the event, less a platform fee per
-- successful transaction (default RM1.00) and the payment gateway charges.
--
-- Signed by two parties through private links (same as vouchers):
--   organiser -> the organiser's authorised person
--   club      -> VCM office bearer (Pengerusi / Setiausaha)
-- =====================================================================

alter table public.documents drop constraint if exists documents_doc_type_check;
alter table public.documents add constraint documents_doc_type_check
  check (doc_type in ('payment_voucher', 'invoice', 'receipt', 'agreement'));

alter table public.document_signers drop constraint if exists document_signers_role_check;
alter table public.document_signers add constraint document_signers_role_check
  check (role in ('checker', 'recipient', 'maker', 'witness', 'organiser', 'club'));

create or replace function public.doc_prefix(p_type text)
returns text
language sql immutable
as $$
  select case p_type when 'payment_voucher' then 'VCM-PV'
                     when 'invoice'         then 'VCM-INV'
                     when 'receipt'         then 'VCM-RES'
                     when 'agreement'       then 'VCM-AGR' end;
$$;

-- Replaces the 021 version: adds agreements (two signers, no money total).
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
  elsif p_type = 'agreement' then
    if jsonb_array_length(p_signers) <> 2
       or not exists (select 1 from jsonb_array_elements(p_signers) s where s ->> 'role' = 'organiser')
       or not exists (select 1 from jsonb_array_elements(p_signers) s where s ->> 'role' = 'club') then
      raise exception 'An agreement needs the organiser and VCM to sign';
    end if;
    if btrim(coalesce(p_data ->> 'organiser_name', '')) = '' then raise exception 'Organiser name is required'; end if;
    if btrim(coalesce(p_data ->> 'event_name', '')) = '' then raise exception 'Event name is required'; end if;
    if coalesce(p_data ->> 'fee_cents', '') !~ '^[0-9]{1,5}$' then raise exception 'Platform fee is not valid'; end if;
    if coalesce(p_data ->> 'payout_days', '') !~ '^[0-9]{1,2}$' then raise exception 'Payout days are not valid'; end if;
  else
    if jsonb_array_length(p_signers) > 0 then raise exception 'Invoices and receipts are not signed'; end if;
    if p_type = 'invoice' and btrim(coalesce(p_data ->> 'bill_to_name', '')) = '' then raise exception 'Bill-to name is required'; end if;
    if p_type = 'receipt' and btrim(coalesce(p_data ->> 'received_from', '')) = '' then raise exception 'Received-from name is required'; end if;
    if p_type = 'invoice' and coalesce(p_data ->> 'due_on', '') <> '' and (p_data ->> 'due_on') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Due date is not valid'; end if;
    v_data := jsonb_set(p_data, '{items}', public.doc_clean_lines(p_data -> 'items'));
    select coalesce(sum((i ->> 'amount_cents')::bigint), 0) into v_total from jsonb_array_elements(v_data -> 'items') i;
    if p_type = 'receipt' then v_status := 'completed'; end if;
  end if;
  if p_type <> 'agreement' and (v_total <= 0 or v_total > 100000000) then
    raise exception 'Total must be between RM0.01 and RM1,000,000';
  end if;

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
