-- =====================================================================
-- Vespa Club Malaysia: 023 cooperative applicants (Jadual Pertama)
-- Run AFTER 007. Safe to run again.
--
-- Online version of "Lampiran C - Jadual Pertama, Peraturan-Peraturan
-- Koperasi 2010: Senarai Pemohon". Anyone with the link
-- (borang/koperasi.html) fills in their details and signs; AJK see the
-- list on ahli/koperasi.html, export it and print it in the Jadual
-- Pertama layout for the cooperative registration.
-- =====================================================================

create table if not exists public.coop_applicants (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (char_length(full_name) between 3 and 150),
  nric        text not null unique check (nric ~ '^[0-9]{12}$'),
  age         smallint check (age between 0 and 120),
  occupation  text not null check (char_length(occupation) between 2 and 100),
  address     text not null check (char_length(address) between 10 and 400),
  phone       text not null check (phone ~ '^\+?[0-9][0-9 -]{7,18}$'),
  email       text check (char_length(email) <= 150),
  member_no   text check (char_length(member_no) <= 20),
  signature   text not null check (char_length(signature) <= 400000),
  consent_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists coop_applicants_created_idx on public.coop_applicants (created_at);

alter table public.coop_applicants enable row level security;
drop policy if exists coop_applicants_staff_select on public.coop_applicants;
create policy coop_applicants_staff_select on public.coop_applicants
  for select to authenticated using (public.is_staff());
revoke all on public.coop_applicants from anon;
revoke insert, update, delete on public.coop_applicants from authenticated;
grant select on public.coop_applicants to authenticated;

-- Public: submit once per NRIC. Age is worked out from the NRIC (YYMMDD).
create or replace function public.coop_apply(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_ic   text := regexp_replace(coalesce(p ->> 'nric', ''), '[^0-9]', '', 'g');
  v_yy   integer;
  v_dob  date;
  v_age  integer;
  v_now  date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_sig  text := coalesce(p ->> 'signature', '');
  v_no   integer;
begin
  if v_ic !~ '^[0-9]{12}$' then raise exception 'NRIC must be 12 digits'; end if;
  v_yy := substr(v_ic, 1, 2)::integer;
  begin
    v_dob := make_date(case when v_yy > extract(year from v_now)::integer % 100 then 1900 + v_yy else 2000 + v_yy end,
                       substr(v_ic, 3, 2)::integer, substr(v_ic, 5, 2)::integer);
  exception when others then raise exception 'NRIC date of birth is not valid';
  end;
  v_age := extract(year from age(v_now, v_dob))::integer;
  if v_age < 18 then raise exception 'Applicants must be 18 or older'; end if;
  if char_length(btrim(coalesce(p ->> 'full_name', ''))) < 3 then raise exception 'Full name is required'; end if;
  if char_length(btrim(coalesce(p ->> 'occupation', ''))) < 2 then raise exception 'Occupation is required'; end if;
  if char_length(btrim(coalesce(p ->> 'address', ''))) < 10 then raise exception 'Home address is required'; end if;
  if coalesce(p ->> 'phone', '') !~ '^\+?[0-9][0-9 -]{7,18}$' then raise exception 'Phone number is not valid'; end if;
  if v_sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(v_sig) not between 2000 and 400000 then
    raise exception 'Please draw your signature';
  end if;
  if coalesce(p ->> 'consent', '') <> 'true' then raise exception 'Consent is required'; end if;
  if exists (select 1 from public.coop_applicants where nric = v_ic) then raise exception 'Already registered'; end if;

  insert into public.coop_applicants (full_name, nric, age, occupation, address, phone, email, member_no, signature)
  values (upper(btrim(p ->> 'full_name')), v_ic, v_age, btrim(p ->> 'occupation'), btrim(p ->> 'address'),
          btrim(p ->> 'phone'), nullif(lower(btrim(coalesce(p ->> 'email', ''))), ''),
          nullif(upper(btrim(coalesce(p ->> 'member_no', ''))), ''), v_sig);
  select count(*) into v_no from public.coop_applicants;
  return jsonb_build_object('ok', true, 'count', v_no);
end;
$$;

-- AJK editors: remove a wrong or duplicate entry.
create or replace function public.admin_coop_delete(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only AJK editors can delete entries'; end if;
  delete from public.coop_applicants where id = p_id;
  if not found then raise exception 'Entry not found'; end if;
end;
$$;

revoke all on function public.coop_apply(jsonb), public.admin_coop_delete(uuid) from public;
grant execute on function public.coop_apply(jsonb) to anon, authenticated;
grant execute on function public.admin_coop_delete(uuid) to authenticated;
