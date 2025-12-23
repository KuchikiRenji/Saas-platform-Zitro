# Production Pricing Page Debugging Guide

## Problem
Pricing page shows only loading icon in production (https://zitro.ai/pricing) but works locally.

## Root Causes (Most Likely)

### 1. Environment Variables Not Set in Production ⚠️ MOST COMMON

**Issue**: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are not set in your production build environment.

**How to Check**:
1. Open browser console on https://zitro.ai/pricing
2. Look for: `⚠️ Supabase not configured`
3. Or check: `console.log(import.meta.env.VITE_SUPABASE_URL)`

**Fix**:
- Set environment variables in your deployment platform (Vercel, Netlify, Railway, etc.)
- For Vite, variables must start with `VITE_` to be exposed to the client
- Rebuild and redeploy after setting variables

---

### 2. Network/CORS Issues

**Issue**: Supabase requests are blocked by CORS or network policies.

**How to Check**:
1. Open browser DevTools → Network tab
2. Look for failed requests to `*.supabase.co`
3. Check for CORS errors in console

**Fix**:
- Check Supabase Dashboard → Settings → API → CORS settings
- Add `https://zitro.ai` to allowed origins
- Check if your deployment platform has network restrictions

---

### 3. Supabase Request Timing Out

**Issue**: Request takes too long and hangs.

**How to Check**:
1. Check browser console for: `❌ Timeout: Failed to fetch pricing plans after 10 seconds`
2. Check Network tab for pending requests

**Fix**:
- Check Supabase project status
- Check database connection
- Verify RLS (Row Level Security) policies allow anonymous reads

---

### 4. Build Configuration Issue

**Issue**: Environment variables not included in production build.

**How to Check**:
1. Check your build logs
2. Verify `.env` file is not in `.gitignore` (it shouldn't be for production)
3. Check if build process reads environment variables

**Fix**:
- Ensure environment variables are set in your CI/CD pipeline
- For Vite: Variables must be available at build time
- Rebuild after setting variables

---

## Step-by-Step Debugging

### Step 1: Check Browser Console

1. Open https://zitro.ai/pricing
2. Open DevTools (F12)
3. Go to Console tab
4. Look for:
   - `⚠️ Supabase not configured` → Environment variable issue
   - `❌ Timeout` → Network/timeout issue
   - `❌ Error fetching pricing plans` → Supabase error
   - `📡 Fetching pricing plans` → Request started but hanging

### Step 2: Check Network Tab

1. Open DevTools → Network tab
2. Filter by "supabase"
3. Look for:
   - Failed requests (red)
   - Pending requests (spinning)
   - CORS errors
   - 401/403 errors

### Step 3: Check Environment Variables

**In Browser Console**:
```javascript
// Check if Supabase is configured
console.log('Supabase URL:', import.meta.env.VITE_SUPABASE_URL);
console.log('Supabase Key:', import.meta.env.VITE_SUPABASE_ANON_KEY ? 'Set' : 'NOT SET');
```

**Expected**:
- URL: `https://edmmbwiifjmruhzvlgnh.supabase.co`
- Key: `Set` (should show "Set", not the actual key)

### Step 4: Check Deployment Platform

**Vercel**:
1. Go to Project Settings → Environment Variables
2. Add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Redeploy

**Netlify**:
1. Site Settings → Build & Deploy → Environment
2. Add variables
3. Redeploy

**Railway/Render**:
1. Project Settings → Variables
2. Add variables
3. Redeploy

---

## Quick Fixes

### Fix 1: Add Environment Variables

If environment variables are missing:

1. **Get your Supabase credentials**:
   - Go to Supabase Dashboard
   - Project Settings → API
   - Copy:
     - Project URL
     - `anon` `public` key

2. **Set in deployment platform**:
   ```
   VITE_SUPABASE_URL=https://edmmbwiifjmruhzvlgnh.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```

3. **Redeploy**

### Fix 2: Check Supabase RLS Policies

If requests are failing with 401/403:

1. Go to Supabase Dashboard
2. Table Editor → `subscription_plans`
3. Check RLS policies
4. Ensure anonymous users can SELECT:
   ```sql
   CREATE POLICY "Allow anonymous read" ON subscription_plans
   FOR SELECT USING (true);
   ```

### Fix 3: Verify Build Process

Ensure your build process includes environment variables:

**Vite** (automatic):
- Variables starting with `VITE_` are included
- Available at build time

**Check build logs**:
- Look for environment variable warnings
- Verify variables are being read

---

## Code Changes Made

I've updated `Pricing.tsx` to:
1. ✅ Add 10-second timeout
2. ✅ Add console logging for debugging
3. ✅ Better error messages
4. ✅ Handle network failures

After deploying these changes, check the browser console for detailed error messages.

---

## Next Steps

1. **Deploy the updated code** (with timeout and logging)
2. **Check browser console** on production
3. **Share the console output** with me if issue persists
4. **Verify environment variables** are set in deployment platform

---

## Common Deployment Platforms

### Vercel
```bash
# Set via CLI
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY

# Or via Dashboard
# Project → Settings → Environment Variables
```

### Netlify
```bash
# Set via CLI
netlify env:set VITE_SUPABASE_URL "https://..."
netlify env:set VITE_SUPABASE_ANON_KEY "..."

# Or via Dashboard
# Site Settings → Build & Deploy → Environment
```

### Railway
```bash
# Via Dashboard
# Project → Variables → Add Variable
```

---

## Still Not Working?

If after all these steps it still doesn't work:

1. **Share browser console output** (all messages)
2. **Share Network tab** (screenshot of failed requests)
3. **Share deployment platform** (Vercel, Netlify, etc.)
4. **Share build logs** (if available)

This will help identify the exact issue.

