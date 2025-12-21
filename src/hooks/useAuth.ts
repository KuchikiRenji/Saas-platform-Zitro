import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { User, Session, AuthError } from '@supabase/supabase-js';

interface UserProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  locale: string;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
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
    loading: true,
    error: null,
  });

  const fetchProfile = useCallback(async (userId: string) => {
    // First, try to fetch existing profile
    const { data, error } = await supabase
      .from('users_profile')
      .select('*')
      .eq('id', userId)
      .single();

    // If profile exists, return it
    if (data && !error) {
      return data as UserProfile;
    }

    // If profile doesn't exist, try to create it (non-blocking)
    // Get user info from auth to populate profile
    try {
      const { data: { user } } = await supabase.auth.getUser(userId);
      
      if (!user) {
        return null;
      }

      // Try to create profile, but don't wait if it fails
      const { data: newProfile, error: createError } = await supabase
        .from('users_profile')
        .insert({
          id: userId,
          display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || null,
          locale: user.user_metadata?.locale || null,
        })
        .select()
        .single();

      if (createError) {
        // If it's a duplicate/conflict error, profile might have been created by trigger
        // Try fetching again
        if (createError.message?.includes('duplicate') || createError.message?.includes('already exists')) {
          const { data: retryData } = await supabase
            .from('users_profile')
            .select('*')
            .eq('id', userId)
            .single();
          if (retryData) {
            return retryData as UserProfile;
          }
        }
        console.error('Error creating user profile:', createError);
        return null;
      }

      return newProfile as UserProfile;
    } catch (err) {
      console.error('Error in fetchProfile:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error) {
        setState({ user: null, profile: null, session: null, loading: false, error });
        return;
      }

      if (session?.user) {
        const profile = await fetchProfile(session.user.id);
        setState({
          user: session.user,
          profile,
          session,
          loading: false,
          error: null,
        });
      } else {
        setState({ user: null, profile: null, session: null, loading: false, error: null });
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          const profile = await fetchProfile(session.user.id);
          setState({
            user: session.user,
            profile,
            session,
            loading: false,
            error: null,
          });
        } else if (event === 'SIGNED_OUT') {
          setState({
            user: null,
            profile: null,
            session: null,
            loading: false,
            error: null,
          });
        } else if (event === 'TOKEN_REFRESHED' && session) {
          setState(prev => ({ ...prev, session }));
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }

    // Wait for session to be available and fetch profile
    if (data?.user) {
      const profile = await fetchProfile(data.user.id);
      setState({
        user: data.user,
        profile,
        session: data.session,
        loading: false,
        error: null,
      });
    } else {
      setState(prev => ({ ...prev, loading: false }));
    }

    return { data };
  }, [fetchProfile]);

  const resendConfirmationEmail = useCallback(async (email: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        // Enhance error message for SMTP/email configuration issues
        if (error.code === 'unexpected_failure' || error.message?.includes('500') || error.message?.includes('Internal Server Error')) {
          error.message = 'Unable to send confirmation email. SMTP is not configured in Supabase Dashboard. Please configure SMTP.com in Settings → Auth → SMTP Settings.';
        } else if (error.message?.includes('email') && (error.message?.includes('send') || error.message?.includes('Error sending'))) {
          error.message = 'Unable to send confirmation email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      setState(prev => ({ ...prev, error: null, loading: false }));
      return { data: { success: true } };
    } catch (err: any) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to resend confirmation email';
      const error = { message: errorMessage } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  const signUpWithEmail = useCallback(async (
    email: string, 
    password: string,
    metadata?: { full_name?: string; locale?: string }
  ) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      // Handle errors from Supabase Auth (usually SMTP configuration issues)
      if (error) {
        // Check for 500 errors or internal server errors
        const is500Error = error.status === 500 || 
                          error.message?.includes('500') || 
                          error.message?.includes('Internal Server Error') ||
                          error.code === 'unexpected_failure';
        
        // Enhance error message for SMTP/email configuration issues
        if (is500Error || error.code === 'unexpected_failure') {
          error.message = 'Unable to send confirmation email. SMTP is not configured in Supabase Dashboard. Please configure SMTP.com in Settings → Auth → SMTP Settings.';
        } else if (error.message?.includes('email') && (error.message?.includes('send') || error.message?.includes('Error sending'))) {
          error.message = 'Unable to send confirmation email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      // Reset loading state immediately after successful signup
      // Profile creation will happen asynchronously (non-blocking)
      setState(prev => ({ ...prev, error: null, loading: false }));

      // If user was created successfully, try to create their profile asynchronously
      // Note: Profile creation is non-blocking - we don't wait for it to complete
      // The database trigger should handle profile creation automatically
      if (data?.user) {
        const userId = data.user.id;
        const userEmail = data.user.email;
        // Attempt to create profile asynchronously (fire-and-forget)
        // The database trigger will create it automatically, but we try here as a backup
        (async () => {
          try {
            const { error: profileError } = await supabase
              .from('users_profile')
              .insert({
                id: userId,
                display_name: metadata?.full_name || userEmail?.split('@')[0] || null,
                locale: metadata?.locale || null,
              });

            if (profileError && !profileError.message?.includes('duplicate') && !profileError.message?.includes('already exists')) {
              console.error('Error creating user profile during signup:', profileError);
            }
          } catch (profileErr) {
            // Silently fail - profile will be created by database trigger or on first login
            console.debug('Profile creation deferred (will be created by trigger or on login):', profileErr);
          }
        })();
      }

      return { data };
    } catch (err: any) {
      // Catch network errors, 500 errors, or other exceptions
      let errorMessage = 'Signup failed';
      
      if (err instanceof Error) {
        if (err.message.includes('Failed to fetch')) {
          errorMessage = 'Network error: Unable to connect to authentication service. Please check your internet connection.';
        } else if (err.message.includes('500') || err.message.includes('Internal Server Error')) {
          errorMessage = 'Unable to send confirmation email. SMTP is not configured in Supabase Dashboard. Please configure SendGrid SMTP in Settings → Auth → SMTP Settings.';
        } else {
          errorMessage = err.message;
        }
      } else if (err?.status === 500 || err?.statusCode === 500) {
        errorMessage = 'Unable to send confirmation email. SMTP is not configured in Supabase Dashboard. Please configure SendGrid SMTP in Settings → Auth → SMTP Settings.';
      } else if (err?.message) {
        errorMessage = err.message;
      }
      
      // Return error in a way that the component can handle
      const error = {
        message: errorMessage,
        status: err?.status || err?.statusCode || 500,
      } as unknown as AuthError;
      
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  const signInWithOAuth = useCallback(async (provider: 'google' | 'github' | 'discord') => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setState(prev => ({ ...prev, error }));
    }
    return error ? { error } : { data };
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setState(prev => ({ ...prev, error }));
      return { error };
    }
    return {};
  }, []);

  const updateProfile = useCallback(async (updates: Partial<UserProfile>) => {
    if (!state.user) return { error: new Error('Not authenticated') };

    const { data, error } = await supabase
      .from('users_profile')
      .update(updates)
      .eq('id', state.user.id)
      .select()
      .single();

    if (error) return { error };

    setState(prev => ({ ...prev, profile: data as UserProfile }));
    return { data };
  }, [state.user]);

  const resetPasswordForEmail = useCallback(async (email: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback`,
      });

      if (error) {
        // Enhance error message for SMTP/email configuration issues
        if (error.code === 'unexpected_failure' || error.message?.includes('500') || error.message?.includes('Internal Server Error')) {
          error.message = 'Unable to send password reset email. SMTP is not configured in Supabase Dashboard. Please configure SMTP.com in Settings → Auth → SMTP Settings.';
        } else if (error.message?.includes('email') && (error.message?.includes('send') || error.message?.includes('Error sending'))) {
          error.message = 'Unable to send password reset email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      setState(prev => ({ ...prev, error: null, loading: false }));
      return { data: { success: true } };
    } catch (err: any) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to send password reset email';
      const error = { message: errorMessage } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      setState(prev => ({ ...prev, error: null, loading: false }));
      return { data: { success: true } };
    } catch (err: any) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update password';
      const error = { message: errorMessage } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  return {
    ...state,
    isAuthenticated: !!state.user,
    signInWithEmail,
    signUpWithEmail,
    signInWithOAuth,
    signOut,
    updateProfile,
    resetPasswordForEmail,
    updatePassword,
    resendConfirmationEmail,
  };
}
