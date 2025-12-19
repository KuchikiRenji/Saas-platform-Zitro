# How to Get Supabase API URL and Anon Key

This guide shows you how to copy your Supabase credentials for local development.

---

## 🚀 Quick Steps

### Step 1: Start Supabase
```powershell
supabase start
```

Wait for it to finish starting (this may take 1-2 minutes the first time).

### Step 2: Get Your Credentials

Choose one of these methods:

---

## Method 1: Using Supabase CLI (Easiest) ✅

**Run this command:**
```powershell
supabase status
```

**You'll see output like this:**
```
         API URL: http://127.0.0.1:54321
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
    Inbucket URL: http://127.0.0.1:54324
      anon key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0
service_role key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU
```

**Copy these values:**
- **API URL**: `http://127.0.0.1:54321`
- **anon key**: The long string starting with `eyJhbGci...`

---

## Method 2: Using Supabase Studio (Web Interface) 🌐

1. **Open your browser** and go to:
   ```
   http://127.0.0.1:54323
   ```

2. **Click on "Settings"** (gear icon) in the left sidebar

3. **Click on "API"** in the settings menu

4. **You'll see:**
   - **Project URL** (this is your API URL)
   - **anon public** key (this is your anon key)

5. **Click the copy button** next to each value to copy them

---

## Method 3: Check Startup Output 📋

When you run `supabase start`, the credentials are printed at the end of the output. Scroll up in your terminal to find them.

---

## Method 4: Using the Helper Script 🛠️

I've created a PowerShell script for you:

```powershell
.\get-supabase-credentials.ps1
```

This will display your credentials automatically.

---

## 📝 What to Do With These Values

Once you have your credentials, add them to your `.env` file:

**Create or edit `.env` in your project root (`D:\zitro\.env`):**

```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Replace the values** with the ones you copied from `supabase status`.

---

## 🔍 Troubleshooting

### "supabase: command not found"
- **Solution**: Install Supabase CLI
  ```powershell
  npm install -g supabase
  ```
  Or use Scoop:
  ```powershell
  scoop install supabase
  ```

### "Supabase not running"
- **Solution**: Start Supabase first
  ```powershell
  supabase start
  ```

### Can't access Studio (http://127.0.0.1:54323)
- **Check**: Make sure Supabase is running (`supabase status`)
- **Check**: Make sure Docker Desktop is running
- **Try**: Wait a minute and refresh the page

### Credentials look different each time
- **This is normal!** Local Supabase generates new keys each time you reset.
- Just copy the new values to your `.env` file.

---

## 💡 Pro Tip

If you're using the same local Supabase instance, you only need to copy the credentials once. They stay the same until you run `supabase stop` and `supabase start` again.

---

## 📚 Related Files

- `.env` - Your environment variables file
- `API_KEYS_DOCUMENTATION.md` - Full API keys documentation
- `get-supabase-credentials.ps1` - Helper script

