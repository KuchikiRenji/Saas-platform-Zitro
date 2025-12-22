# How to Get Your Square Plan IDs

## Step 1: Log into Square Dashboard

1. Go to [Square Dashboard](https://squareup.com/dashboard) (or [Sandbox Dashboard](https://developer.squareup.com/apps))
2. Navigate to **Subscriptions** → **Plans**

## Step 2: Find Your Plan IDs

For each plan (Beginner, Pro, Premium), you need to find the **Plan Variation ID**:

1. Click on the plan
2. Look for "Plan Variation ID" or "Catalog Object ID"
3. It will look something like: `YOUR_PLAN_VARIATION_ID` (a long alphanumeric string)

You should have created 6 plans total:
- Beginner Monthly
- Beginner Annual
- Pro Monthly  
- Pro Annual
- Premium Monthly
- Premium Annual

## Step 3: Update the Database

Once you have all 6 plan variation IDs, run the SQL script below in your Supabase SQL Editor.

Replace the placeholder values with your actual Square plan variation IDs.


