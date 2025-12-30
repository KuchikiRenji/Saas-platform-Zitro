import { useState, useEffect, useCallback } from 'react';

interface UserProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  locale: string;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
}

interface User {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface Session {
  access_token: string;
  user: User;
}

interface AuthError {
  message: string;
  code?: string;
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  loading: boolean;
  error: AuthError | null;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    profile: null,
    session: null,
    loading: false,
    error: null,
  });

  // Stub functions that return errors indicating backend is not available
  const signInWithEmail = useCallback(async (_email: string, _password: string) => {
    const error: AuthError = { message: 'Authentication is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const signUpWithEmail = useCallback(async (
    _email: string, 
    _password: string,
    _metadata?: { full_name?: string; locale?: string }
  ) => {
    const error: AuthError = { message: 'Authentication is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const signInWithOAuth = useCallback(async (_provider: 'google' | 'github' | 'discord') => {
    const error: AuthError = { message: 'Authentication is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error }));
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    setState({
      user: null,
      profile: null,
      session: null,
      loading: false,
      error: null,
    });
    return {};
  }, []);

  const updateProfile = useCallback(async (_updates: Partial<UserProfile>) => {
    const error: AuthError = { message: 'Profile updates are not available. Backend has been removed.' };
    return { error };
  }, []);

  const resetPasswordForEmail = useCallback(async (_email: string) => {
    const error: AuthError = { message: 'Password reset is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const updatePassword = useCallback(async (_newPassword: string) => {
    const error: AuthError = { message: 'Password update is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const resendConfirmationEmail = useCallback(async (_email: string) => {
    const error: AuthError = { message: 'Email resend is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const verifyOtp = useCallback(async (_email: string, _token: string) => {
    const error: AuthError = { message: 'OTP verification is not available. Backend has been removed.' };
    setState(prev => ({ ...prev, error, loading: false }));
    return { error };
  }, []);

  const validateSession = useCallback(async (_silent = false) => {
    return false;
  }, []);

  return {
    ...state,
    isAuthenticated: false,
    signInWithEmail,
    signUpWithEmail,
    signInWithOAuth,
    signOut,
    updateProfile,
    resetPasswordForEmail,
    updatePassword,
    resendConfirmationEmail,
    verifyOtp,
    validateSession,
  };
}
