import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';
import { SUPABASE_CONFIG } from '@/constants/apiKeys';

const supabaseUrl = SUPABASE_CONFIG.URL;
const supabaseAnonKey = SUPABASE_CONFIG.ANON_KEY;
export const SUPABASE_CONFIGURED = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export const SUPABASE_ERROR_CODES = {
  NO_ROWS_RETURNED: 'PGRST116',
} as const;

export const getEdgeFunctionUrl = (functionName: string) => 
  `${supabaseUrl}/functions/v1/${functionName}`;

export type PaywallErrorPayload = {
  error: {
    code: 'PAYWALL_REQUIRED';
    message: string;
    action: string;
  };
};

export class PaywallRequiredError extends Error {
  readonly code = 'PAYWALL_REQUIRED' as const;
  readonly action: string;

  constructor(message: string, action: string) {
    super(message);
    this.name = 'PaywallRequiredError';
    this.action = action;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isPaywallErrorPayload = (value: unknown): value is PaywallErrorPayload => {
  if (!isRecord(value)) return false;
  const error = value.error;
  if (!isRecord(error)) return false;
  return error.code === 'PAYWALL_REQUIRED' && typeof error.message === 'string' && typeof error.action === 'string';
};

const readJsonSafely = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
};

const dispatchPaywall = (message: string) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('app:show-paywall', { detail: { feature: message, forced: true } }));
};

export async function invokeEdgeFunction<T>(
  functionName: string,
  body?: Record<string, unknown>,
  options?: { method?: string }
): Promise<T> {
  if (!SUPABASE_CONFIGURED) {
    throw new Error('Supabase is not configured. Please check your .env file and ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.');
  }
  const { data: { session } } = await supabase.auth.getSession();
  
  try {
    const response = await fetch(getEdgeFunctionUrl(functionName), {
      method: options?.method || 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token || supabaseAnonKey}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 402) {
      const payload = await readJsonSafely(response);
      if (isPaywallErrorPayload(payload)) {
        dispatchPaywall(payload.error.message);
        throw new PaywallRequiredError(payload.error.message, payload.error.action);
      }
      throw new Error('PAYWALL_REQUIRED');
    }

    if (!response.ok) {
      const payload = await readJsonSafely(response);
      if (isRecord(payload) && typeof payload.error === 'string') {
        throw new Error(payload.error);
      }
      if (typeof payload === 'string') {
        throw new Error(payload);
      }
      throw new Error(`Edge function error: ${response.status}`);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Failed to fetch') {
      console.error('Network Error calling edge function:', functionName, error);
      throw new Error(`Network Error: Could not connect to Supabase Edge Function "${functionName}". This might be due to missing environment variables, CORS, or the function not being deployed.`);
    }
    throw error;
  }
}

export async function invokeEdgeFunctionBlob(
  functionName: string,
  body?: Record<string, unknown>,
  options?: { method?: string }
): Promise<Blob> {
  if (!SUPABASE_CONFIGURED) {
    throw new Error('Supabase is not configured. Please check your .env file.');
  }
  const { data: { session } } = await supabase.auth.getSession();
  
  try {
    const response = await fetch(getEdgeFunctionUrl(functionName), {
      method: options?.method || 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token || supabaseAnonKey}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 402) {
      const payload = await readJsonSafely(response);
      if (isPaywallErrorPayload(payload)) {
        dispatchPaywall(payload.error.message);
        throw new PaywallRequiredError(payload.error.message, payload.error.action);
      }
      throw new Error('PAYWALL_REQUIRED');
    }

    if (!response.ok) {
      const payload = await readJsonSafely(response);
      if (isRecord(payload) && typeof payload.error === 'string') {
        throw new Error(payload.error);
      }
      if (typeof payload === 'string') {
        throw new Error(payload);
      }
      throw new Error(`Edge function error: ${response.status}`);
    }

    return await response.blob();
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Failed to fetch') {
      throw new Error(`Network Error: Could not connect to Supabase Edge Function "${functionName}".`);
    }
    throw error;
  }
}

export async function invokeEdgeFunctionFormData<T>(
  functionName: string,
  formData: FormData,
  headers?: Record<string, string>,
  options?: { method?: string }
): Promise<T> {
  if (!SUPABASE_CONFIGURED) {
    throw new Error('Supabase is not configured. Please check your .env file.');
  }
  const { data: { session } } = await supabase.auth.getSession();

  try {
    const response = await fetch(getEdgeFunctionUrl(functionName), {
      method: options?.method || 'POST',
      headers: {
        'Authorization': `Bearer ${session?.access_token || supabaseAnonKey}`,
        ...(headers ?? {}),
      },
      body: formData,
    });

    if (response.status === 402) {
      const payload = await readJsonSafely(response);
      if (isPaywallErrorPayload(payload)) {
        dispatchPaywall(payload.error.message);
        throw new PaywallRequiredError(payload.error.message, payload.error.action);
      }
      throw new Error('PAYWALL_REQUIRED');
    }

    if (!response.ok) {
      const payload = await readJsonSafely(response);
      if (isRecord(payload) && typeof payload.error === 'string') {
        throw new Error(payload.error);
      }
      if (typeof payload === 'string') {
        throw new Error(payload);
      }
      throw new Error(`Edge function error: ${response.status}`);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Failed to fetch') {
      throw new Error(`Network Error: Could not connect to Supabase Edge Function "${functionName}".`);
    }
    throw error;
  }
}

export type { Database };
