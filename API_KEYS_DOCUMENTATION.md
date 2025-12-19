# API Keys Documentation for Zitro AI Project

This document lists all API keys and environment variables used in the project, organized by where they're used and their purpose.

## 📋 Table of Contents
- [Frontend API Keys](#frontend-api-keys)
- [Backend Edge Function API Keys](#backend-edge-function-api-keys)
- [Supabase Configuration](#supabase-configuration)
- [Environment Variables Summary](#environment-variables-summary)
- [How to Set Up API Keys](#how-to-set-up-api-keys)

---

## 🎨 Frontend API Keys

**Location:** `src/constants/apiKeys.ts`

These are defined in the frontend code but are **NOT actively used** (all set to empty strings). The actual API calls go through Supabase Edge Functions which handle authentication server-side.

### Defined (but unused directly):
- `OPENAI` - OpenAI API key (empty)
- `ANTHROPIC` - Anthropic/Claude API key (empty)
- `ELEVENLABS` - ElevenLabs text-to-speech API key (empty)
- `LEMONSQUEEZY` - LemonSqueezy payment API key (empty)
- `RUNWAY` - Runway ML video generation API key (empty)
- `APIFY` - Apify web scraping API key (empty)
- `SQUARE.APP_ID` - Square application ID (hardcoded sandbox: `sandbox-sq0idb-dMIn6zpMOMzBVF9SL_AM6Q`)
- `SQUARE.LOCATION_ID` - Square location ID (hardcoded sandbox: `LKXHQZGTCYFT4`)
- `SQUARE.ACCESS_TOKEN` - Square access token (empty)
- `DISCORD_URL` - Discord webhook URL (empty)

**Note:** The frontend uses Supabase Edge Functions as a proxy, so API keys are stored server-side in environment variables, not in the frontend code.

---

## ⚙️ Backend Edge Function API Keys

**Location:** `supabase/functions/*/index.ts`

These are used in Supabase Edge Functions and must be set as environment variables (secrets) in Supabase.

### 1. **OpenAI API Key**
- **Variable:** `OPENAI_API_KEY`
- **Used in:**
  - `generate-script` - Script generation using GPT-4o-mini
  - `openai-proxy` - General OpenAI API proxy (transcriptions, speech, images, chat)
  - `transcribe-url` - Audio/video transcription using Whisper
- **How to get:** https://platform.openai.com/api-keys
- **Required for:** AI script generation, text-to-speech, image generation, transcriptions

### 2. **ElevenLabs API Key**
- **Variable:** `ELEVENLABS_API_KEY`
- **Used in:** `elevenlabs-proxy` - Text-to-speech and voice cloning
- **How to get:** https://elevenlabs.io/app/settings/api-keys
- **Required for:** Voice synthesis and voice cloning features

### 3. **Runway ML API Key**
- **Variable:** `RUNWAY_API_KEY`
- **Used in:** `runway-proxy` - Text-to-video generation
- **How to get:** https://runwayml.com/ (API section)
- **Required for:** AI video generation from text prompts

### 4. **Apify Token**
- **Variable:** `APIFY_TOKEN`
- **Used in:**
  - `apify-proxy` - General Apify API proxy
  - `transcribe-url` - YouTube, TikTok, Instagram URL resolution
- **How to get:** https://console.apify.com/account/integrations
- **Required for:** Web scraping, social media content extraction

### 5. **Pexels API Key**
- **Variable:** `PEXELS_API_KEY`
- **Used in:** `stock-media-search` - Stock video search
- **How to get:** https://www.pexels.com/api/
- **Required for:** Stock video search functionality

### 6. **Unsplash Access Key**
- **Variable:** `UNSPLASH_ACCESS_KEY`
- **Used in:** `stock-media-search` - Stock image search
- **How to get:** https://unsplash.com/developers
- **Required for:** Stock image search functionality

### 7. **Square Access Token**
- **Variable:** `SQUARE_ACCESS_TOKEN`
- **Used in:**
  - `square-create-payment` - One-time credit pack purchases
  - `square-create-subscription-checkout` - Subscription checkout links
- **How to get:** https://developer.squareup.com/apps
- **Required for:** Payment processing and subscriptions

### 8. **Square Signature Key**
- **Variable:** `SQUARE_SIGNATURE_KEY`
- **Used in:** `square-webhook` - Webhook signature verification
- **How to get:** From Square Developer Dashboard (Webhooks section)
- **Required for:** Secure webhook processing

### 9. **Square API URL** (Optional)
- **Variable:** `SQUARE_API_URL`
- **Default:** 
  - Sandbox: `https://connect.squareupsandbox.com` (for subscriptions)
  - Sandbox: `https://connect.squareupsandbox.com/v2/payments` (for payments)
- **Used in:** Square payment functions
- **Note:** Leave unset to use sandbox, or set to production URL for live payments

### 10. **Resend API Key**
- **Variable:** `RESEND_API_KEY`
- **Used in:** `send-email` - Email sending service
- **How to get:** https://resend.com/api-keys
- **Required for:** Sending transactional emails (purchase confirmations, etc.)

### 11. **Site URL** (Optional)
- **Variable:** `SITE_URL`
- **Default:** `http://localhost:3000`
- **Used in:** `square-create-subscription-checkout` - Redirect URL after payment
- **Note:** Set to your production domain in production

---

## 🗄️ Supabase Configuration

### Frontend Environment Variables
**Location:** `.env` file in project root

- `VITE_SUPABASE_URL` - Supabase project URL
  - Local: `http://127.0.0.1:54321`
  - Production: Your Supabase project URL
- `VITE_SUPABASE_ANON_KEY` - Supabase anonymous/public key
  - Get from: Supabase Dashboard → Settings → API

### Backend Environment Variables (Auto-provided by Supabase)
These are automatically available to Edge Functions:

- `SUPABASE_URL` - Supabase project URL (auto-set)
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key with admin privileges (auto-set)
  - **⚠️ WARNING:** Never expose this in frontend code!

---

## 📝 Environment Variables Summary

### For Local Development

#### Frontend (`.env` file):
```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<from-supabase-status>
```

#### Backend (Supabase Edge Function Secrets):
Set these using Supabase CLI or Dashboard:

```bash
# Set secrets for local development
supabase secrets set OPENAI_API_KEY=sk-...
supabase secrets set ELEVENLABS_API_KEY=...
supabase secrets set RUNWAY_API_KEY=...
supabase secrets set APIFY_TOKEN=...
supabase secrets set PEXELS_API_KEY=...
supabase secrets set UNSPLASH_ACCESS_KEY=...
supabase secrets set SQUARE_ACCESS_TOKEN=...
supabase secrets set SQUARE_SIGNATURE_KEY=...
supabase secrets set RESEND_API_KEY=...
supabase secrets set SITE_URL=http://localhost:3000
```

### For Production

Set the same secrets in your Supabase project dashboard:
1. Go to: **Project Settings → Edge Functions → Secrets**
2. Add each key-value pair
3. Or use Supabase CLI: `supabase secrets set KEY=value --project-ref your-project-ref`

---

## 🔑 How to Set Up API Keys

### Option 1: Using Supabase CLI (Recommended for Local)

```bash
# Set a secret
supabase secrets set OPENAI_API_KEY=sk-your-key-here

# List all secrets
supabase secrets list

# Remove a secret
supabase secrets unset OPENAI_API_KEY
```

### Option 2: Using Supabase Dashboard

1. Go to your Supabase project dashboard
2. Navigate to **Settings → Edge Functions → Secrets**
3. Click **Add new secret**
4. Enter the key name and value
5. Click **Save**

### Option 3: Using Environment Variables (Local Development)

For local Supabase development, you can also set environment variables before starting:

```bash
# Windows PowerShell
$env:OPENAI_API_KEY="sk-..."
supabase start

# Linux/Mac
export OPENAI_API_KEY="sk-..."
supabase start
```

---

## 🎯 API Key Requirements by Feature

### Core Features (Always Required)
- ✅ `SUPABASE_URL` / `VITE_SUPABASE_URL`
- ✅ `SUPABASE_SERVICE_ROLE_KEY` / `VITE_SUPABASE_ANON_KEY`

### Optional Features (Required only if using that feature)

| Feature | Required API Keys |
|---------|------------------|
| **Script Generation** | `OPENAI_API_KEY` |
| **Text-to-Speech** | `ELEVENLABS_API_KEY` or `OPENAI_API_KEY` |
| **Voice Cloning** | `ELEVENLABS_API_KEY` |
| **Video Generation** | `RUNWAY_API_KEY` |
| **Transcription** | `OPENAI_API_KEY`, `APIFY_TOKEN` (for YouTube/TikTok) |
| **Stock Media Search** | `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY` |
| **Payments** | `SQUARE_ACCESS_TOKEN`, `SQUARE_SIGNATURE_KEY` |
| **Email Sending** | `RESEND_API_KEY` |

---

## 🔒 Security Best Practices

1. **Never commit API keys to Git**
   - Use `.env` files (already in `.gitignore`)
   - Use Supabase secrets for Edge Functions

2. **Use different keys for development and production**
   - Local: Use test/sandbox keys
   - Production: Use production keys

3. **Rotate keys regularly**
   - Especially if exposed or compromised

4. **Use least privilege**
   - Only grant necessary permissions to API keys

5. **Monitor API usage**
   - Set up alerts for unusual activity
   - Review usage regularly

---

## 📚 Additional Resources

- [OpenAI API Documentation](https://platform.openai.com/docs)
- [ElevenLabs API Documentation](https://elevenlabs.io/docs)
- [Runway ML API Documentation](https://docs.runwayml.com/)
- [Square Developer Documentation](https://developer.squareup.com/docs)
- [Supabase Edge Functions Secrets](https://supabase.com/docs/guides/functions/secrets)
- [Resend API Documentation](https://resend.com/docs)

---

## ❓ Troubleshooting

### "API key not set" errors
- Check that secrets are set: `supabase secrets list`
- Verify the key name matches exactly (case-sensitive)
- Restart Supabase: `supabase stop && supabase start`

### Frontend can't connect to Supabase
- Verify `.env` file exists and has correct values
- Check `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- Restart dev server after changing `.env`

### Edge Functions return 500 errors
- Check Edge Function logs: `supabase functions logs <function-name>`
- Verify required API keys are set as secrets
- Check API key validity (test in API provider dashboard)

