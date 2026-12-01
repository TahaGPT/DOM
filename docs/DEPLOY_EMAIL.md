# Email sign-in on the hosted project

The app uses **codes typed in the app**, never links, so no redirect addresses are involved.

## For testing (no email service)
Supabase → Authentication → Sign In / Providers → **Email** → turn **Confirm email** off → Save.
Sign-up then logs in straight away. "Forgot password" still needs real email. Don't launch like this: anyone could register an address they don't own.

## Before real users
1. **SMTP:** Authentication → Emails → SMTP settings (e.g. Brevo). Supabase's built-in mailer is heavily rate-limited and meant for the project's own team.
2. **Confirm email** on.
3. **Templates:** paste `supabase/templates/confirmation.html` into "Confirm signup" and `supabase/templates/recovery.html` into "Reset password". The default templates contain a link instead of the code (`{{ .Token }}`).
4. **Minimum password length** 8 (same as the app).
