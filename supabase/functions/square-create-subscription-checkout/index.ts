import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const requestSchema = z.object({
  plan_id: z.string().uuid(),
  interval: z.enum(['monthly', 'annual']),
})

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )

  try {
    console.log('📥 Request received:', { method: req.method, origin: req.headers.get('origin') })
    
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      console.error('❌ Missing Authorization header')
      throw new Error('Missing Authorization header')
    }

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    
    if (authError || !user) {
      console.error('❌ Auth error:', authError)
      throw new Error('Unauthorized')
    }

    console.log('✅ User authenticated:', user.id)

    const body = await req.json()
    console.log('📄 Request body:', { plan_id: body.plan_id, interval: body.interval })
    
    const { plan_id, interval } = requestSchema.parse(body)

    const { data: plan, error: planError } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', plan_id)
      .eq('is_active', true)
      .single()

    if (planError || !plan) {
      console.error('❌ Plan not found:', planError)
      throw new Error('Subscription plan not found')
    }

    console.log('✅ Plan found:', plan.name)

    const squarePlanId = interval === 'annual' 
      ? plan.square_plan_id_annual 
      : plan.square_plan_id_monthly

    if (!squarePlanId) {
      console.error('❌ Missing Square plan ID for interval:', interval)
      throw new Error(`Square plan ID not configured for ${interval} billing`)
    }

    const SQUARE_ACCESS_TOKEN = Deno.env.get('SQUARE_ACCESS_TOKEN')
    const SQUARE_API_URL = Deno.env.get('SQUARE_API_URL') || 'https://connect.squareupsandbox.com'
    const SQUARE_LOCATION_ID = Deno.env.get('SQUARE_LOCATION_ID')
    
    if (!SQUARE_ACCESS_TOKEN) {
      console.error('❌ SQUARE_ACCESS_TOKEN not configured')
      throw new Error('Server configuration error: Missing Square Token')
    }

    if (!SQUARE_LOCATION_ID) {
      console.error('❌ SQUARE_LOCATION_ID not configured')
      throw new Error('Server configuration error: Missing Square Location ID')
    }

    console.log('✅ Square API configured:', SQUARE_API_URL)
    console.log('✅ Using plan ID:', squarePlanId)

    const customerId = await getOrCreateSquareCustomer(supabase, user.id, SQUARE_ACCESS_TOKEN, SQUARE_API_URL)
    console.log('✅ Customer ID:', customerId)

    // Create subscription - Square will use phases from the plan variation
    const subscriptionRequest = {
      idempotency_key: crypto.randomUUID(),
      location_id: SQUARE_LOCATION_ID,
      customer_id: customerId,
      plan_variation_id: squarePlanId,
      // For RELATIVE pricing, phases are defined in the plan variation itself
      // We just need to reference it - no need to pass phases here
    }

    console.log('📤 Creating subscription with request:', JSON.stringify(subscriptionRequest, null, 2))

    const subscriptionResponse = await fetch(`${SQUARE_API_URL}/v2/subscriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SQUARE_ACCESS_TOKEN}`,
        'Square-Version': '2024-01-18',
      },
      body: JSON.stringify(subscriptionRequest),
    })

    const subscriptionResult = await subscriptionResponse.json()

    if (!subscriptionResponse.ok) {
      console.error('❌ Square Subscription Error:', subscriptionResult)
      const errorDetail = subscriptionResult.errors?.[0]?.detail || subscriptionResult.errors?.[0]?.field || subscriptionResult.errors?.[0]?.code || 'Subscription creation failed'
      throw new Error(errorDetail)
    }

    const subscription = subscriptionResult.subscription
    console.log('✅ Subscription created:', subscription?.id)

    // Get invoice URL for payment
    const invoiceId = subscription?.invoice_ids?.[0]
    let checkoutUrl = `${Deno.env.get('SITE_URL') || 'http://localhost:3000'}/pricing?success=true`

    if (invoiceId) {
      // Get invoice to find payment URL
      const invoiceResponse = await fetch(`${SQUARE_API_URL}/v2/invoices/${invoiceId}`, {
        headers: {
          'Authorization': `Bearer ${SQUARE_ACCESS_TOKEN}`,
          'Square-Version': '2024-01-18',
        },
      })

      const invoiceResult = await invoiceResponse.json()
      if (invoiceResponse.ok && invoiceResult.invoice?.public_url) {
        checkoutUrl = invoiceResult.invoice.public_url
        console.log('✅ Invoice URL:', checkoutUrl)
      }
    }

    // Save subscription record
    const { error: dbError } = await supabase
      .from('user_subscriptions')
      .upsert({
        user_id: user.id,
        plan_id: plan_id,
        square_subscription_id: subscription?.id || null,
        square_customer_id: customerId,
        billing_interval: interval,
        status: subscription?.status === 'ACTIVE' ? 'active' : 'pending',
        current_period_start: subscription?.start_date || new Date().toISOString(),
        current_period_end: subscription?.charged_through_date || null,
        cancel_at_period_end: false,
      }, {
        onConflict: 'user_id',
      })

    if (dbError) {
      console.warn('⚠️ DB Error (non-fatal):', dbError)
    }

    console.log('✅ Returning checkout URL:', checkoutUrl)

    return new Response(JSON.stringify({ 
      url: checkoutUrl,
      subscription_id: subscription?.id,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    console.error('❌ Error in square-create-subscription-checkout:', error)
    
    if (error instanceof z.ZodError) {
      console.error('Validation error:', error.errors)
      return new Response(JSON.stringify({ error: 'Invalid request', details: error.errors }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      })
    }
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    console.error('Error message:', errorMessage)
    
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})

async function getOrCreateSquareCustomer(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  squareToken: string,
  squareApiUrl: string
): Promise<string> {
  // Check if customer already exists in user_subscriptions
  const { data: existingSub } = await supabase
    .from('user_subscriptions')
    .select('square_customer_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (existingSub?.square_customer_id) {
    console.log('Using existing Square customer:', existingSub.square_customer_id)
    return existingSub.square_customer_id
  }

  // Get user details from auth
  const { data: { user }, error: userError } = await supabase.auth.admin.getUserById(userId)
  
  if (userError || !user) {
    console.error('Failed to get user:', userError)
    throw new Error('Failed to retrieve user information')
  }

  // Get display name from profile if available
  const { data: profile } = await supabase
    .from('users_profile')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle()

  console.log('Creating Square customer for:', user.email)
  
  const customerResponse = await fetch(`${squareApiUrl}/v2/customers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${squareToken}`,
      'Square-Version': '2024-01-18',
    },
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      given_name: profile?.display_name || user?.email?.split('@')[0] || 'Customer',
      email_address: user?.email || undefined,
    }),
  })

  const customerResult = await customerResponse.json()

  if (!customerResponse.ok) {
    console.error('Square customer creation failed:', customerResult)
    throw new Error(customerResult.errors?.[0]?.detail || 'Failed to create Square customer')
  }

  const customerId = customerResult.customer?.id
  if (!customerId) {
    throw new Error('No customer ID returned from Square')
  }

  console.log('Square customer created:', customerId)
  
  // Save Square customer ID to user profile for future use
  const { error: updateError } = await supabase
    .from('users_profile')
    .update({ square_customer_id: customerId })
    .eq('id', userId)
  
  if (updateError) {
    console.warn('Failed to save Square customer ID to profile:', updateError)
    // Don't throw - the subscription can still proceed
  }
  
  return customerId
}




