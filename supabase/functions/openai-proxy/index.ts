import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts'
import { createServiceSupabaseClient, getBearerToken, hasActiveSubscription, paywallPayload, requireAuthenticatedUser } from '../_shared/auth.ts'
import { jsonResponse } from '../_shared/http.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-openai-path',
}

const action = 'OPEN_PRICING'
const allowedPaths = new Set(['/audio/transcriptions', '/audio/speech', '/images/generations', '/chat/completions'])

const jsonRequestSchema = z.object({
  path: z.string(),
  method: z.string().optional(),
  body: z.unknown().optional(),
})

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabase = createServiceSupabaseClient()
    const token = getBearerToken(req.headers.get('Authorization'))
    if (!token) return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders)

    const user = await requireAuthenticatedUser(supabase, token)
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders)

    const active = await hasActiveSubscription(supabase, user.id)
    if (!active) return jsonResponse(paywallPayload('Active subscription required', action), 402, corsHeaders)

    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY')
    if (!OPENAI_API_KEY) {
      return jsonResponse({ error: 'Server configuration error' }, 500, corsHeaders)
    }

    const contentType = req.headers.get('content-type') || ''
    
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      const path = req.headers.get('x-openai-path') || '/audio/transcriptions'
      if (!allowedPaths.has(path)) return jsonResponse({ error: 'Invalid OpenAI path' }, 400, corsHeaders)
      
      const response = await fetch(`https://api.openai.com/v1${path}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        body: formData
      })
      
      const data = await response.json()
      return jsonResponse(data, response.status, corsHeaders)
    }

    const parsed = jsonRequestSchema.parse(await req.json())
    const path = parsed.path
    if (!allowedPaths.has(path)) return jsonResponse({ error: 'Invalid OpenAI path' }, 400, corsHeaders)
    const method = parsed.method || 'POST'
    const body = parsed.body ?? null
    const response = await fetch(`https://api.openai.com/v1${path}`, {
      method: method || 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify(body)
    })

    const respContentType = response.headers.get('content-type')
    if (respContentType && (respContentType.includes('audio') || respContentType.includes('application/octet-stream'))) {
        const blob = await response.blob()
        return new Response(blob, {
            headers: { ...corsHeaders, 'Content-Type': respContentType },
            status: response.status,
        })
    } else {
        const data = await response.json()
        return jsonResponse(data, response.status, corsHeaders)
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonResponse({ error: 'Invalid request' }, 400, corsHeaders)
    }
    return jsonResponse({ error: error instanceof Error ? error.message : 'Request failed' }, 400, corsHeaders)
  }
})
