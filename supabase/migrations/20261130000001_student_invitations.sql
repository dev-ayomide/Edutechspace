-- Bulk onboarding: invite a student to a stack by email, without a join application.
-- Allowed for admins (any stack) and for the stack's own leads. Mirrors create_lead_invitation:
--   * an email that already belongs to a student with no active stack is added to the stack directly (returns null)
--   * a new email gets a pending 'student' invitation (the on_auth_user_created trigger joins them when they sign up)
-- Called by the bulk-invite Edge Function as the signed-in caller, so the checks here are the real authorisation.
create or replace function public.create_student_invitation(p_email text, p_stack_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_id uuid;
  v_profile public.profiles;
begin
  if not (public.is_admin() or public.is_lead_of(p_stack_id)) then
    raise exception 'You can only invite students to your own stacks' using errcode = 'insufficient_privilege';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(v_email) > 254 then
    raise exception 'Enter a valid email address' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.stacks where id = p_stack_id and is_active) then
    raise exception 'Unknown or inactive stack' using errcode = 'foreign_key_violation';
  end if;

  select * into v_profile from public.profiles where lower(email) = v_email;
  if found then
    if v_profile.role <> 'student' then
      raise exception 'This email already belongs to a % account', v_profile.role using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.stack_members where user_id = v_profile.id and stack_id = p_stack_id and status in ('active', 'completed')) then
      raise exception 'This student is already in this stack' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.stack_members where user_id = v_profile.id and status = 'active') then
      raise exception 'This student is already in an active stack' using errcode = 'check_violation';
    end if;
    insert into public.stack_members (user_id, stack_id) values (v_profile.id, p_stack_id);
    perform public.write_audit('invite_student', 'stack_member', v_profile.id::text, jsonb_build_object('stack_id', p_stack_id, 'added_directly', true));
    return null;
  end if;

  insert into public.invitations (email, role, stack_id, invited_by)
  values (v_email, 'student', p_stack_id, (select auth.uid()))
  on conflict (email, stack_id, role) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'This email already has a pending invitation to this stack' using errcode = 'check_violation';
  end if;
  perform public.write_audit('invite_student', 'invitation', v_id::text, jsonb_build_object('email', v_email, 'stack_id', p_stack_id));
  return v_id;
end $$;

revoke execute on function public.create_student_invitation(text, uuid) from public, anon;
grant execute on function public.create_student_invitation(text, uuid) to authenticated;
