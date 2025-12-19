# Database Setup Guide

This guide will help you set up the database schema for your Zitro AI project.

## ✅ What Has Been Created

I've created a comprehensive database migration file at:
```
supabase/migrations/20240101000000_initial_schema.sql
```

This migration includes:
- ✅ All database tables (18 tables)
- ✅ All enums (8 enums)
- ✅ Database functions (5 functions)
- ✅ Row Level Security (RLS) policies
- ✅ Indexes for performance
- ✅ Storage buckets and policies
- ✅ Triggers for auto-updating timestamps
- ✅ Default data (subscription plans, credit packs, cost rates)

## 🚀 How to Apply the Migration

### Option 1: Using Supabase CLI (Recommended)

**Step 1: Make sure Supabase CLI is installed**
```powershell
# Check if installed
supabase --version

# If not installed, install it:
npm install -g supabase
# OR using Scoop:
scoop install supabase
```

**Step 2: Start Supabase**
```powershell
supabase start
```

**Step 3: Apply the migration**
```powershell
# This will apply all migrations in supabase/migrations/
supabase db reset
```

The `db reset` command will:
- Drop all existing tables
- Apply all migrations from scratch
- Seed the database with default data

**Alternative: Just apply migrations without resetting**
```powershell
supabase migration up
```

---

### Option 2: Using Supabase Studio (Web Interface)

**Step 1: Start Supabase**
```powershell
supabase start
```

**Step 2: Open Supabase Studio**
Open your browser and go to: `http://127.0.0.1:54323`

**Step 3: Run the SQL**
1. Click on **"SQL Editor"** in the left sidebar
2. Click **"New query"**
3. Open the migration file: `supabase/migrations/20240101000000_initial_schema.sql`
4. Copy the entire contents
5. Paste into the SQL Editor
6. Click **"Run"** (or press Ctrl+Enter)

---

### Option 3: Using psql (PostgreSQL client)

**Step 1: Get database connection string**
```powershell
supabase status
```

Look for the `DB URL` line, it will look like:
```
DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

**Step 2: Run the migration**
```powershell
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/migrations/20240101000000_initial_schema.sql
```

---

## 📋 What Gets Created

### Tables Created:
1. `users_profile` - User profile information
2. `projects` - Video editing projects
3. `processing_jobs` - Background job tracking
4. `media_files` - Media file references
5. `user_credits` - Credit balance tracking
6. `credit_transactions` - Credit transaction history
7. `subscription_plans` - Subscription plan definitions
8. `user_subscriptions` - User subscription records
9. `generated_content` - AI-generated content
10. `voice_profiles` - Voice cloning profiles
11. `purchases` - One-time purchase records
12. `credit_packs` - Credit pack products
13. `purchase_items` - Items in purchases
14. `digital_products` - Digital products
15. `email_events` - Email sending tracking
16. `analytics_events` - Analytics event tracking
17. `stock_media_cache` - Stock media search cache
18. `cost_rates` - Cost tracking for admin

### Functions Created:
1. `add_credits()` - Add credits to user account
2. `consume_credits()` - Deduct credits from user account
3. `check_storage_limit()` - Check user storage usage
4. `get_user_stats()` - Get user statistics
5. `reset_monthly_credits()` - Reset monthly credits (for cron)

### Storage Buckets Created:
1. `exports` - For exported videos (private)
2. `media` - For user-uploaded media (private)

### Default Data:
- 3 subscription plans (Free, Pro, Premium)
- 3 credit packs (Starter, Creator, Pro)
- Cost rates for all job types

---

## 🔍 Verify the Setup

After applying the migration, verify it worked:

### Using Supabase Studio:
1. Go to `http://127.0.0.1:54323`
2. Click on **"Table Editor"** in the left sidebar
3. You should see all the tables listed

### Using SQL:
```sql
-- Check if tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Check if functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_type = 'FUNCTION';
```

---

## 🐛 Troubleshooting

### "Migration already applied" error
If you see this, the migration was already run. You can:
- Use `supabase db reset` to start fresh (⚠️ deletes all data)
- Or continue - your database is already set up!

### "Table already exists" errors
This means some tables already exist. You can:
- Drop the existing tables manually
- Or use `supabase db reset` to start fresh

### "Permission denied" errors
Make sure you're using the service role key or running as the postgres user.

### Migration file not found
Make sure the file is at:
```
supabase/migrations/20240101000000_initial_schema.sql
```

---

## 🔄 Updating the Schema

If you need to make changes to the schema later:

1. Create a new migration file:
   ```powershell
   supabase migration new your_migration_name
   ```

2. Add your SQL changes to the new file

3. Apply it:
   ```powershell
   supabase migration up
   ```

---

## 📚 Next Steps

After the database is set up:

1. ✅ Set up your `.env` file with Supabase credentials
2. ✅ Start your frontend: `npm run dev`
3. ✅ Test creating a user account
4. ✅ Test creating a project

---

## 💡 Pro Tips

- **Backup before reset**: If you have important data, export it before running `db reset`
- **Use migrations**: Always use migration files instead of manually changing the database
- **Test locally first**: Test all migrations locally before applying to production
- **Check logs**: If something fails, check Supabase logs: `supabase logs`

---

## 📞 Need Help?

If you encounter issues:
1. Check the Supabase logs: `supabase logs`
2. Verify Docker is running (required for local Supabase)
3. Check the migration file for syntax errors
4. Try running the SQL manually in Supabase Studio to see specific error messages

