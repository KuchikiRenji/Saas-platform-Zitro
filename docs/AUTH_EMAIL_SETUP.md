# Why signup verification emails don't send (and how to fix it)

## Cause

Verification codes are sent by **Supabase Auth**, not by this app's code. When a user signs up, the app calls `supabase.auth.signUp()`. Supabase then tries to send the confirmation email (with the OTP). If that send fails, the user never receives the code.

Supabase’s **default** email sender has strict limits:

- Emails are only sent to **addresses that are members of your Supabase project’s organization** (team). Other addresses get "Email address not authorized" or similar.
- **Very low rate limits** (e.g. a few emails per hour).
- Not intended for production; delivery is best-effort and can fail without a clear error in the app.

So in practice, **verification emails will not reliably reach real users until you configure custom SMTP** for the Supabase project.

## Fix: Configure custom SMTP in Supabase

1. Open **[Supabase Dashboard](https://supabase.com/dashboard)** → your project.
2. Go to **Authentication** → **Providers** → **Email**.
3. Ensure **“Confirm email”** is enabled (so signup requires verification).
4. Under **SMTP Settings**, enable **Custom SMTP** and set:
   - **Sender email**: address your SMTP provider allows (e.g. `noreply@yourdomain.com`).
   - **Sender name**: e.g. your app name.
   - **Host / Port / Username / Password**: from your SMTP provider (Resend, AWS SES, SendGrid, Postmark, Brevo, etc.).

Supabase docs: [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## After configuring SMTP

- New signups should receive the verification email (check spam if not).
- “Resend confirmation email” will also use your SMTP.
- If it still fails, check **Authentication → Logs** in the dashboard for SMTP errors and your provider’s logs for bounces or blocks.

## Summary

| What                         | Who sends it        | Where it’s configured          |
|-----------------------------|---------------------|---------------------------------|
| Signup verification email   | Supabase Auth       | Dashboard → Auth → Email → SMTP |
| Payment/receipt emails     | This app (edge fn) | `send-email` function / env    |

So: **verification code doesn’t send because the Supabase project is not using custom SMTP.** Configure SMTP as above to fix it.
