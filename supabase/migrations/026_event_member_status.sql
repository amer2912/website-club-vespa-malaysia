-- =====================================================================
-- Vespa Club Malaysia: 026 member / non-member status for the counter
-- event_order_members(event): for each PAID order of the event, whether the
-- buyer is a VCM member:
--   member_price  : paid the member price (logged in to the member portal)
--   member_normal : paid the normal price, but their email or phone matches
--                   a member record (members table)
--   non_member    : no match
-- plus the member number. Counter staff and AJK who can read the event get
-- this without reading the members table itself.
-- Run AFTER 025. Safe to run again.
-- =====================================================================

create or replace function public.event_order_members(p_event text)
returns table (order_id uuid, status text, member_no text)
language sql stable security definer set search_path = public
as $$
  select o.id,
         case when o.member_id is not null then 'member_price'
              when m.member_no is not null then 'member_normal'
              else 'non_member' end,
         coalesce(mm.member_no, m.member_no)
  from public.event_orders o
  left join public.members mm on mm.id = o.member_id
  left join lateral (
    select x.member_no from public.members x
     where x.member_no is not null
       and (lower(x.email) = lower(o.email)
            or (length(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g')) >= 9
                and length(regexp_replace(coalesce(o.phone, ''), '\D', '', 'g')) >= 9
                and right(regexp_replace(x.phone, '\D', '', 'g'), 9) = right(regexp_replace(o.phone, '\D', '', 'g'), 9)))
     order by x.member_no
     limit 1) m on true
  where o.event_id = p_event and o.status = 'paid' and public.can_read_event(p_event);
$$;

revoke all on function public.event_order_members(text) from public, anon;
grant execute on function public.event_order_members(text) to authenticated;
