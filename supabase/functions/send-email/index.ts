import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { Resend } from "https://esm.sh/resend@2.0.0"
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts'
import { jsonResponse } from '../_shared/http.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const requestSchema = z.object({
  to: z.union([z.string().email(), z.array(z.string().email()).min(1)]),
  subject: z.string().min(1).max(200),
  html: z.string().min(1).max(250000),
})

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!serviceRoleKey) {
      return jsonResponse({ error: 'Server configuration error' }, 500, corsHeaders)
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    const apiKeyHeader = req.headers.get('apikey') ?? ''
    const isServiceRoleCaller = authHeader === `Bearer ${serviceRoleKey}` || apiKeyHeader === serviceRoleKey
    if (!isServiceRoleCaller) {
      return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders)
    }

    const parsed = requestSchema.parse(await req.json())
    const to = parsed.to
    const subject = parsed.subject
    const html = parsed.html
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

    if (!RESEND_API_KEY) {
      return jsonResponse({ error: 'Server configuration error' }, 500, corsHeaders)
    }

    const resend = new Resend(RESEND_API_KEY)

    const { data, error } = await resend.emails.send({
      from: 'Zitro AI Support <support@zitro.ai>',
      to: Array.isArray(to) ? to : [to],
      subject: subject,
      html: html,
    })

    if (error) {
      return jsonResponse({ error: error.message }, 502, corsHeaders)
    }

    return jsonResponse({ sent: true, id: data?.id ?? null }, 200, corsHeaders)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonResponse({ error: 'Invalid request' }, 400, corsHeaders)
    }
    return jsonResponse({ error: error instanceof Error ? error.message : 'Request failed' }, 400, corsHeaders)
  }
})
