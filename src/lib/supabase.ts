// Stub implementation - backend has been removed
export const SUPABASE_CONFIGURED = false;

export const SUPABASE_ERROR_CODES = {
  NO_ROWS_RETURNED: 'PGRST116',
} as const;

// Stub supabase client
export const supabase = {
  auth: {
    signOut: async () => ({ error: null }),
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async (_token: string) => ({ data: { user: null }, error: null }),
  },
  from: (_table: string) => ({
    select: () => ({ eq: () => ({ single: async () => ({ data: null, error: null }) }) }),
    insert: () => ({ select: () => ({ single: async () => ({ data: null, error: null }) }) }),
    update: () => ({ eq: () => ({ select: () => ({ single: async () => ({ data: null, error: null }) }) }) }),
    delete: () => ({ eq: async () => ({ error: null }) }),
  }),
  storage: {
    from: (_bucket: string) => ({
      upload: async () => ({ error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: '' }, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
      remove: async () => ({ error: null }),
    }),
  },
  channel: (_name: string) => ({
    on: () => ({
      on: () => ({
        subscribe: () => ({}),
      }),
    }),
  }),
  removeChannel: (_channel: any) => {},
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

export function getEdgeFunctionUrl(_functionName: string): string {
  return '';
}

export async function invokeEdgeFunction<T>(
  _functionName: string,
  _body?: Record<string, unknown>,
  _options?: { method?: string }
): Promise<T> {
  throw new Error('Backend is not available. All database and backend functionality has been removed.');
}

export async function invokeEdgeFunctionBlob(
  _functionName: string,
  _body?: Record<string, unknown>,
  _options?: { method?: string }
): Promise<Blob> {
  throw new Error('Backend is not available. All database and backend functionality has been removed.');
}

export async function invokeEdgeFunctionFormData<T>(
  _functionName: string,
  _formData: FormData,
  _customHeaders?: Record<string, string>,
  _options?: { method?: string; path?: string }
): Promise<T> {
  throw new Error('Backend is not available. All database and backend functionality has been removed.');
}

