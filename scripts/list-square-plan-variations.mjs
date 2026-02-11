#!/usr/bin/env node
/**
 * Lists Square SUBSCRIPTION_PLAN_VARIATION IDs for subscription_plans table.
 * Run: SQUARE_ACCESS_TOKEN=xxx SQUARE_API_URL=https://connect.squareup.com node scripts/list-square-plan-variations.mjs
 * Or put SQUARE_ACCESS_TOKEN and optionally SQUARE_API_URL in .env in project root (script loads .env if dotenv is available).
 */

const SQUARE_ACCESS_TOKEN = process.env.SQUARE_ACCESS_TOKEN;
const SQUARE_API_URL = (process.env.SQUARE_API_URL || 'https://connect.squareup.com').replace(/\/$/, '');

try {
  require('dotenv').config();
} catch (_) {}

const token = process.env.SQUARE_ACCESS_TOKEN || SQUARE_ACCESS_TOKEN;
const baseUrl = (process.env.SQUARE_API_URL || SQUARE_API_URL || 'https://connect.squareup.com').replace(/\/$/, '');

if (!token) {
  console.error('Missing SQUARE_ACCESS_TOKEN. Set it in .env or: SQUARE_ACCESS_TOKEN=... node scripts/list-square-plan-variations.mjs');
  process.exit(1);
}

const headers = {
  'Authorization': `Bearer ${token}`,
  'Square-Version': '2024-01-18',
};

async function main() {
  // 1) List plans to get plan id -> plan name
  const plansRes = await fetch(`${baseUrl}/v2/catalog/list?types=SUBSCRIPTION_PLAN`, { headers });
  const plansJson = await plansRes.json();
  if (plansJson.errors?.length) {
    console.error('Square API error (plans):', plansJson.errors);
    process.exit(1);
  }
  const planIdToName = {};
  for (const o of plansJson.objects || []) {
    if (o.type === 'SUBSCRIPTION_PLAN' && o.subscription_plan_data?.name) {
      planIdToName[o.id] = o.subscription_plan_data.name;
    }
  }

  // 2) List variations
  const varRes = await fetch(`${baseUrl}/v2/catalog/list?types=SUBSCRIPTION_PLAN_VARIATION`, { headers });
  const varJson = await varRes.json();
  if (varJson.errors?.length) {
    console.error('Square API error (variations):', varJson.errors);
    process.exit(1);
  }

  const variations = (varJson.objects || [])
    .filter(o => o.type === 'SUBSCRIPTION_PLAN_VARIATION')
    .map(o => ({
      variation_id: o.id,
      frequency_name: o.subscription_plan_variation_data?.name || '?',
      parent_plan_id: o.subscription_plan_variation_data?.subscription_plan_id,
      plan_name: planIdToName[o.subscription_plan_variation_data?.subscription_plan_id] || '?',
    }));

  console.log('\n--- Square subscription plan VARIATION IDs (use these in Supabase subscription_plans) ---\n');
  console.log('Plan name (from Square)          | Frequency (variation) | variation_id');
  console.log('---------------------------------|------------------------|----------------------------------');
  for (const v of variations) {
    const freq = (v.frequency_name || '?').replace(/\s+/g, ' ').slice(0, 22);
    console.log(`${String(v.plan_name).padEnd(32)} | ${freq.padEnd(22)} | ${v.variation_id}`);
  }
  console.log('\n→ For Annual: use the variation_id from the row where Plan name is e.g. "Pro Annual" (or frequency is Annual).');
  console.log('→ For Monthly: use the variation_id from the row where Plan name is e.g. "Pro Monthly" (or frequency is Monthly).\n');

  // Build SQL: map "Beginner Monthly" -> monthly, "Beginner Annual" -> annual, etc.
  const byTier = {};
  for (const v of variations) {
    const name = (v.plan_name || '').toLowerCase();
    if (name.includes('beginner')) {
      byTier.beginner = byTier.beginner || {};
      if (name.includes('annual')) byTier.beginner.annual = v.variation_id;
      else byTier.beginner.monthly = v.variation_id;
    } else if (name.includes('pro ') || name === 'pro') {
      byTier.pro = byTier.pro || {};
      if (name.includes('annual')) byTier.pro.annual = v.variation_id;
      else byTier.pro.monthly = v.variation_id;
    } else if (name.includes('premium')) {
      byTier.premium = byTier.premium || {};
      if (name.includes('annual')) byTier.premium.annual = v.variation_id;
      else byTier.premium.monthly = v.variation_id;
    }
  }

  console.log('\n--- SQL to run in Supabase (replace if your plan names differ) ---\n');
  if (byTier.beginner?.monthly || byTier.beginner?.annual) {
    console.log(`-- Beginner`);
    console.log(`UPDATE subscription_plans SET square_plan_id_monthly = '${byTier.beginner.monthly || ''}', square_plan_id_annual = '${byTier.beginner.annual || ''}' WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';`);
  }
  if (byTier.pro?.monthly || byTier.pro?.annual) {
    console.log(`-- Pro`);
    console.log(`UPDATE subscription_plans SET square_plan_id_monthly = '${byTier.pro.monthly || ''}', square_plan_id_annual = '${byTier.pro.annual || ''}' WHERE name ILIKE '%pro%';`);
  }
  if (byTier.premium?.monthly || byTier.premium?.annual) {
    console.log(`-- Premium`);
    console.log(`UPDATE subscription_plans SET square_plan_id_monthly = '${byTier.premium.monthly || ''}', square_plan_id_annual = '${byTier.premium.annual || ''}' WHERE name ILIKE '%premium%';`);
  }
  console.log('');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
