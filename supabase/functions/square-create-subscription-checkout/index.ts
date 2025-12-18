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
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new Error('Missing Authorization header')

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    
    if (authError || !user) throw new Error('Unauthorized')

    const body = await req.json()
    const { plan_id, interval } = requestSchema.parse(body)

    const { data: plan, error: planError } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', plan_id)
      .eq('is_active', true)
      .single()

    if (planError || !plan) throw new Error('Subscription plan not found')

    const squarePlanId = interval === 'annual' 
      ? plan.square_plan_id_annual 
      : plan.square_plan_id_monthly

    if (!squarePlanId) {
      throw new Error(`Square plan ID not configured for ${interval} billing`)
    }

    const SQUARE_ACCESS_TOKEN = Deno.env.get('SQUARE_ACCESS_TOKEN')
    const SQUARE_API_URL = Deno.env.get('SQUARE_API_URL') || 'https://connect.squareupsandbox.com'
    
    if (!SQUARE_ACCESS_TOKEN) throw new Error('Server configuration error: Missing Square Token')

    const customerId = await getOrCreateSquareCustomer(supabase, user.id, SQUARE_ACCESS_TOKEN, SQUARE_API_URL)

    const checkoutRequest = {
      idempotency_key: crypto.randomUUID(),
      subscription_plan_id: squarePlanId,
      customer_id: customerId,
      start_date: new Date().toISOString().split('T')[0],
      card_id: null,
    }

    const subscriptionResponse = await fetch(`${SQUARE_API_URL}/v2/subscriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SQUARE_ACCESS_TOKEN}`,
        'Square-Version': '2024-01-18',
      },
      body: JSON.stringify(checkoutRequest),
    })

    const subscriptionResult = await subscriptionResponse.json()

    if (!subscriptionResponse.ok) {
      console.error('Square Subscription Error:', subscriptionResult)
      throw new Error(subscriptionResult.errors?.[0]?.detail || 'Subscription creation failed')
    }

    const subscription = subscriptionResult.subscription

    const { error: dbError } = await supabase
      .from('user_subscriptions')
      .upsert({
        user_id: user.id,
        plan_id: plan_id,
        square_subscription_id: subscription.id,
        square_customer_id: customerId,
        billing_interval: interval,
        status: subscription.status === 'ACTIVE' ? 'active' : 'incomplete',
        current_period_start: subscription.start_date || new Date().toISOString(),
        current_period_end: subscription.charged_through_date || null,
        cancel_at_period_end: subscription.canceled_date ? true : false,
      }, {
        onConflict: 'user_id',
      })

    if (dbError) {
      console.error('DB Error:', dbError)
    }

    const paymentLinkResponse = await fetch(`${SQUARE_API_URL}/v2/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SQUARE_ACCESS_TOKEN}`,
        'Square-Version': '2024-01-18',
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        checkout_page_settings: {
          redirect_url: `${Deno.env.get('SITE_URL') || 'http://localhost:3000'}/pricing?success=true`,
          ask_for_shipping_address: false,
        },
        subscription_plan_id: squarePlanId,
        customer_id: customerId,
      }),
    })

    const paymentLinkResult = await paymentLinkResponse.json()

    if (!paymentLinkResponse.ok) {
      throw new Error(paymentLinkResult.errors?.[0]?.detail || 'Payment link creation failed')
    }

    return new Response(JSON.stringify({ 
      url: paymentLinkResult.checkout?.checkout_page_url || paymentLinkResult.checkout_page_url,
      subscription_id: subscription.id,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    if (error instanceof z.ZodError) {
      return new Response(JSON.stringify({ error: 'Invalid request', details: error.errors }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      })
    }
    return new Response(JSON.stringify({ error: error.message }), {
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
  const { data: profile } = await supabase
    .from('users_profile')
    .select('square_customer_id, email, full_name')
    .eq('id', userId)
    .single()

  if (profile?.square_customer_id) {
    return profile.square_customer_id
  }

  const { data: { user } } = await supabase.auth.getUser(userId)
  
  const customerResponse = await fetch(`${squareApiUrl}/v2/customers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${squareToken}`,
      'Square-Version': '2024-01-18',
    },
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      given_name: profile?.full_name || user?.email?.split('@')[0] || 'Customer',
      email_address: profile?.email || user?.email || undefined,
    }),
  })

  const customerResult = await customerResponse.json()

  if (!customerResponse.ok) {
    throw new Error(customerResult.errors?.[0]?.detail || 'Failed to create Square customer')
  }

  const customerId = customerResult.customer?.id
  if (!customerId) {
    throw new Error('No customer ID returned from Square')
  }

  await supabase
    .from('users_profile')
    .update({ square_customer_id: customerId })
    .eq('id', userId)

  return customerId
}




