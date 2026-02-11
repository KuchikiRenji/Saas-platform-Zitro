# Email verification delay – full flow and analysis

Users see the verification code modal quickly, but the email with the code can take **~10 minutes** to arrive. Below is the full path from registration to the email being sent, and where the delay comes from.

---

## 1. Flow from registration to verification email

### Step 1: User submits signup form (frontend)

- **File:** `src/components/pages/auth/Signup.tsx`
- **Action:** User enters name, email, password and submits.
- **Code:** `handleSubmit` calls `signUpWithEmail(trimmedEmail, password, { full_name: name.trim() })`.
- **No delay:** Single call, no client-side waiting for the email.

### Step 2: Auth hook calls Supabase signUp (frontend)

- **File:** `src/hooks/useAuth.ts` → `signUpWithEmail`
- **Action:** Calls `supabase.auth.signUp({ email, password, options: { data: metadata, emailRedirectTo: `${APP_URL}/auth/callback` } })`.
- **Result:** Supabase returns when the user is created and the confirmation email is **queued** (not necessarily sent or delivered).
- **No delay:** One network request; response is typically fast (under a few seconds).

### Step 3: Supabase Auth (server-side, Supabase Cloud)

- **Where:** Supabase Auth (GoTrue) in your **hosted** project.
- **Action:**
  1. Creates the user and sets `email_confirmed_at = null` (because `enable_confirmations = true`).
  2. Generates a confirmation token/OTP and builds the confirmation URL.
  3. **Queues the confirmation email** for delivery.
- **Important:** The HTTP response to `signUp()` is sent **before** the email is actually sent to your SMTP or the default sender. So the 10‑minute delay is **after** the API responds.

### Step 4: Email delivery (Supabase → SMTP → inbox)

- **Who sends the email:** Supabase Auth, using either:
  - **Custom SMTP** (if configured in the **Dashboard** for this project), or
  - **Supabase default sender** (if no custom SMTP is set).
- **Template:** The confirmation email body comes from your template (e.g. `confirmation.html` with `{{ .Token }}` and `{{ .ConfirmationURL }}`). On **Supabase Cloud**, the template and sender are controlled by **Dashboard → Authentication → Email Templates** and **SMTP settings**, not by `config.toml` in the repo.
- **Likely source of delay:** This step (queue + SMTP + provider + inbox) is where a ~10 minute delay is introduced (see below).

### Step 5: User sees verification modal (frontend)

- **File:** `src/components/pages/auth/Signup.tsx`
- **Logic:** If `data?.user && !data?.session`, the app shows `<EmailVerification email={...} />` and stores the email for the OTP step.
- **No delay:** This happens as soon as `signUp()` returns.

### Step 6: User enters OTP and verifies (frontend)

- **File:** `src/components/pages/auth/EmailVerification.tsx` → `verifyOtp(email, otpString)`
- **File:** `src/hooks/useAuth.ts` → `verifyOtp` → `supabase.auth.verifyOtp({ email, token, type: 'signup' })`.
- **No delay:** Verification is a single API call once the user has the code.

---

## 2. Conclusion: no app bug causing the delay

- The **entire delay** is between:
  - Supabase Auth **queuing** the confirmation email (right after creating the user), and  
  - The email **arriving** in the user’s inbox.
- The app does **not**:
  - Wait or poll for the email.
  - Add any artificial delay.
  - Send the email itself (no custom “send verification email” API in your code).
- So there is **no error in the app logic** that would cause the 10‑minute delay. The behaviour is consistent with **slow or rate‑limited email delivery** on the Supabase side (default sender or SMTP/provider).

---

## 3. Why the email can take ~10 minutes

Typical causes on **Supabase Cloud**:

1. **No custom SMTP in Dashboard**  
   If **Project → Authentication → SMTP** is not configured, Supabase uses its **default sender**. That path is often rate‑limited and can have high latency (several minutes to 10+ minutes), especially under load.

2. **Custom SMTP only in repo**  
   Your repo has `supabase/config.toml` with `[auth.email.smtp]` (e.g. send.smtp.com). That file applies to **local/self‑hosted** Supabase. For the **hosted** project (e.g. on supabase.com), only **Dashboard → Authentication → SMTP** is used. So if the hosted project has no SMTP set there, it still uses the default sender and can be slow.

3. **SMTP provider slow or throttling**  
   If you did configure SMTP in the Dashboard, the provider (e.g. send.smtp.com, or others) might queue or throttle, causing delays.

4. **Rate limiting**  
   `config.toml` has `max_frequency = "1s"` for auth email; that only enforces a **minimum** interval between sends, not a 10‑minute delay. Supabase’s internal or provider limits can still add latency.

---

## 4. What to do (recommendations)

### A. Configure SMTP in Supabase Dashboard (main fix)

1. Open **Supabase Dashboard** → your project → **Authentication** → **Email** (or **SMTP** / **Email provider**).
2. **Enable custom SMTP** and set:
   - Host, port, user, password (e.g. Resend, SendGrid, AWS SES, or your current send.smtp.com).
   - Sender address (e.g. `support@zitro.ai`) and, if needed, sender name.
3. Save. New confirmation emails will be sent through this provider, which usually delivers in seconds.

### B. Use a fast, reliable provider

- **Resend**, **SendGrid**, **Postmark**, or **AWS SES** typically deliver within seconds.
- If you keep **send.smtp.com**, check their dashboard for queue/delivery times and any throttling.

### C. Keep templates in sync

- In **Dashboard → Authentication → Email Templates**, set the **Confirm signup** template to match your intended content (e.g. same as `supabase/templates/confirmation.html`), including `{{ .Token }}` and `{{ .ConfirmationURL }}`, so the 8‑digit code and link work as expected.

### D. Optional: Resend from the app

- Your app already has **Resend confirmation email** (e.g. in `EmailVerification.tsx` → `resendConfirmationEmail`). That calls `supabase.auth.resend({ type: 'signup', email })`, which triggers **the same** Supabase Auth email path. So resend will also be slow unless SMTP is fixed in the Dashboard. Fixing SMTP improves both the first email and resends.

---

## 5. Short checklist

| Check | Where | What to verify |
|-------|--------|----------------|
| Custom SMTP | Supabase Dashboard → Auth → SMTP | Enabled and correct host/port/user/pass/sender. |
| Sender/domain | Your SMTP provider | Domain verified, not throttled. |
| Confirm signup template | Dashboard → Auth → Email Templates | Contains `{{ .Token }}` (and optionally `{{ .ConfirmationURL }}`). |
| Repo config | `supabase/config.toml` | Used for local/self‑hosted only; hosted project uses Dashboard. |

---

**Summary:** The registration → verification flow in your app is correct and does not introduce delay. The ~10 minute delay is in **Supabase Auth’s email delivery**. Configuring **custom SMTP in the Supabase Dashboard** (and using a fast provider) is the fix. No code change is required for the delay itself.
