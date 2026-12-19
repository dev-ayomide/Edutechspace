# Invitation and password emails

Templates: `supabase/templates/invite.html` and `recovery.html`. Their links point at our own page with a
`token_hash`; the token is only used when the person presses the button there, so mail scanners that open links
cannot use it up.

## Applying them to the live project

Never use `supabase config push`. In the Supabase dashboard: Authentication > Emails > Templates.

1. Deploy the app first (it handles both old and new links).
2. "Reset password": set the subject from the first line of `recovery.html` and paste the file as the body.
3. "Invite user": the same with `invite.html`.
4. Authentication > URL configuration: both `/accept-invite` and `/reset-password` on the live domain must be listed.
5. Request a reset for your own account and follow it through.

`{{ .RedirectTo }}` is the page the app asked for. Emails sent from the dashboard's own buttons do not set it to one
of these pages, so send from the app instead.
