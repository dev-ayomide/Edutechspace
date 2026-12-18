-- Honest invitation status, and resending.
-- invitations.status turns 'accepted' when the auth account is created, which happens the moment the invite EMAIL IS
-- SENT, not when the person joins. Real progress is derived from the account instead:
--   sent    the link has not been opened (or the email never went out)
--   opened  the link was opened, but the set-up page was not finished
--   joined  they saved their name and password, or have signed in again since
--   revoked the invitation was cancelled
--   removed the account behind an accepted invitation no longer exists
-- (auth.users.encrypted_password is no use here: Supabase sets a temporary one when an invite link is opened.)
create function public.invitation_progress(p_invitation_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when i.status = 'revoked' then 'revoked'
    when u.id is null and i.status = 'pending' then 'sent'
    when u.id is null then 'removed'
    when u.email_confirmed_at is null then 'sent'
    when p.updated_at > u.email_confirmed_at
      or u.last_sign_in_at > u.email_confirmed_at + interval '1 minute' then 'joined'
    else 'opened'
  end
  from public.invitations i
  left join public.profiles p on lower(p.email) = i.email
  left join auth.users u on u.id = p.id
  where i.id = p_invitation_id;
$$;

create function public.list_invitations() returns table (
  id uuid, email text, role public.user_role, stack_id uuid, stack_name text,
  status public.invitation_status, progress text, created_at timestamptz, last_sent_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
  return query
    select i.id, i.email, i.role, i.stack_id, s.name, i.status, public.invitation_progress(i.id), i.created_at,
      greatest(i.created_at, u.invited_at)
    from public.invitations i
    join public.stacks s on s.id = i.stack_id
    left join public.profiles p on lower(p.email) = i.email
    left join auth.users u on u.id = p.id
    order by i.created_at desc;
end $$;

-- Called by the resend-invitation Edge Function as the signed-in caller, so this check is the real authorisation.
-- Returns who to email and how far they got; the function then sends the email.
create function public.resend_invitation(p_invitation_id uuid) returns table (email text, progress text)
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_progress text;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
  select * into v_inv from public.invitations i where i.id = p_invitation_id for update;
  if not found then raise exception 'Invitation not found' using errcode = 'no_data_found'; end if;
  v_progress := public.invitation_progress(p_invitation_id);
  if v_progress = 'joined' then
    raise exception 'This person has already joined' using errcode = 'check_violation';
  elsif v_progress in ('revoked', 'removed') then
    raise exception 'This invitation is no longer active. Send a new one instead.' using errcode = 'check_violation';
  end if;
  -- A lapsed pending invitation would otherwise create an account with no stack (handle_new_user skips expired ones).
  update public.invitations i set expires_at = now() + interval '14 days'
  where i.id = p_invitation_id and i.status = 'pending';
  perform public.write_audit('resend_invitation', 'invitation', p_invitation_id::text,
    jsonb_build_object('email', v_inv.email, 'stack_id', v_inv.stack_id));
  return query select v_inv.email, v_progress;
end $$;

revoke execute on function public.invitation_progress(uuid), public.list_invitations(), public.resend_invitation(uuid)
from public, anon, authenticated;
grant execute on function public.list_invitations(), public.resend_invitation(uuid) to authenticated;
