#!/usr/bin/env node
/**
 * Lists Square catalog ITEM_VARIATION IDs for subscription_plans.square_catalog_item_id.
 * Orders API requires a CatalogItemVariation ID in line_items, not the ITEM ID.
 * Run: SQUARE_ACCESS_TOKEN=xxx SQUARE_API_URL=https://connect.squareup.com node scripts/list-square-catalog-items.mjs
 */

try {
  require('dotenv').config();
} catch (_) {}

const token = process.env.SQUARE_ACCESS_TOKEN;
const baseUrl = (process.env.SQUARE_API_URL || 'https://connect.squareup.com').replace(/\/$/, '');

if (!token) {
  console.error('Missing SQUARE_ACCESS_TOKEN. Set in .env or: SQUARE_ACCESS_TOKEN=... node scripts/list-square-catalog-items.mjs');
  process.exit(1);
}

const headers = {
  'Authorization': `Bearer ${token}`,
  'Square-Version': '2024-01-18',
};

async function main() {
  // Fetch ITEM and ITEM_VARIATION so we can map item name -> variation id
  const [itemsRes, variationsRes] = await Promise.all([
    fetch(`${baseUrl}/v2/catalog/list?types=ITEM`, { headers }),
    fetch(`${baseUrl}/v2/catalog/list?types=ITEM_VARIATION`, { headers }),
  ]);
  const itemsJson = await itemsRes.json();
  const variationsJson = await variationsRes.json();
  if (itemsJson.errors?.length) {
    console.error('Square API error (items):', itemsJson.errors);
    process.exit(1);
  }
  if (variationsJson.errors?.length) {
    console.error('Square API error (variations):', variationsJson.errors);
    process.exit(1);
  }

  const itemIdToName = {};
  for (const o of itemsJson.objects || []) {
    if (o.type === 'ITEM' && o.item_data?.name) {
      itemIdToName[o.id] = o.item_data.name.trim().toLowerCase();
    }
  }

  const variations = (variationsJson.objects || []).filter((o) => o.type === 'ITEM_VARIATION');
  const byTier = { beginner: {}, pro: {}, premium: {} };
  for (const o of variations) {
    const itemId = o.item_variation_data?.item_id;
    const name = itemIdToName[itemId] || '';
    const variationId = o.id;
    const isAnnual = name.includes('annual');
    if (name.includes('beginner') || name.includes('free')) {
      if (isAnnual) byTier.beginner.annual = variationId;
      else byTier.beginner.monthly = variationId;
    } else if (name === 'pro' || name.startsWith('pro ')) {
      if (isAnnual) byTier.pro.annual = variationId;
      else byTier.pro.monthly = variationId;
    } else if (name.includes('premium')) {
      if (isAnnual) byTier.premium.annual = variationId;
      else byTier.premium.monthly = variationId;
    }
  }

  console.log('\n--- Square catalog ITEM_VARIATION IDs (for order template: monthly + annual) ---\n');
  console.log('Beginner  monthly:', byTier.beginner.monthly || '(none)');
  console.log('Beginner  annual:', byTier.beginner.annual || '(none)');
  console.log('Pro       monthly:', byTier.pro.monthly || '(none)');
  console.log('Pro       annual:', byTier.pro.annual || '(none)');
  console.log('Premium   monthly:', byTier.premium.monthly || '(none)');
  console.log('Premium   annual:', byTier.premium.annual || '(none)');

  console.log('\n--- SQL: square_catalog_item_id (monthly) ---\n');
  if (byTier.beginner.monthly) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id = '${byTier.beginner.monthly}' WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';`);
  }
  if (byTier.pro.monthly) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id = '${byTier.pro.monthly}' WHERE name ILIKE '%pro%';`);
  }
  if (byTier.premium.monthly) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id = '${byTier.premium.monthly}' WHERE name ILIKE '%premium%';`);
  }
  console.log('\n--- SQL: square_catalog_item_id_annual (for Annual invoice amount; run after migration) ---\n');
  if (byTier.beginner.annual) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id_annual = '${byTier.beginner.annual}' WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';`);
  }
  if (byTier.pro.annual) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id_annual = '${byTier.pro.annual}' WHERE name ILIKE '%pro%';`);
  }
  if (byTier.premium.annual) {
    console.log(`UPDATE subscription_plans SET square_catalog_item_id_annual = '${byTier.premium.annual}' WHERE name ILIKE '%premium%';`);
  }
  console.log('');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
