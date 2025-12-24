import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { User, Session, AuthError } from '@supabase/supabase-js';
import { APP_URL } from '../constants/apiKeys';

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

  // Clear all existing sessions and user data before new login
  const clearExistingSessions = useCallback(async () => {
    try {
      // First, sign out any existing session (this is the most important step)
      try {
        const { data: { session: existingSession } } = await supabase.auth.getSession();
        if (existingSession) {
          // Sign out existing session first
          await supabase.auth.signOut();
          // Wait a bit to ensure sign out completes
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      } catch (err) {
        // If signOut fails, try to clear storage anyway
        console.warn('Sign out failed, clearing storage:', err);
      }
      
      // Clear localStorage - do this synchronously
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (
            key.startsWith('sb-') || 
            key.includes('supabase') || 
            key.includes('auth') ||
            key.includes('user') ||
            key.includes('profile') ||
            key.includes('credits') ||
            key.includes('subscription')
          )) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(key => {
          try {
            localStorage.removeItem(key);
          } catch (e) {
            // Ignore individual removal errors
          }
        });
      } catch (err) {
        // Ignore localStorage errors
      }
      
      // Clear sessionStorage
      try {
        const sessionKeysToRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (key && (
            key.includes('auth') || 
            key.includes('token') || 
            key.includes('session') ||
            key.includes('user') ||
            key.includes('profile') ||
            key === 'zitro_sid'
          )) {
            sessionKeysToRemove.push(key);
          }
        }
        sessionKeysToRemove.forEach(key => {
          try {
            sessionStorage.removeItem(key);
          } catch (e) {
            // Ignore individual removal errors
          }
        });
      } catch (err) {
        // Ignore sessionStorage errors
      }
      
      // Verify session is cleared
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          // If session still exists, try one more time
          await supabase.auth.signOut();
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      } catch (err) {
        // Ignore verification errors
      }
    } catch (err) {
      // Non-blocking - proceed with login even if cleanup fails
      console.warn('Session cleanup warning:', err);
    }
  }, []);

  // Fetch user profile from database
  const fetchProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    try {
      // Try to fetch existing profile
      const { data, error } = await supabase
        .from('users_profile')
        .select('*')
        .eq('id', userId)
        .single();

      if (data && !error) {
        return data as UserProfile;
      }

      // Profile doesn't exist - try to create it
      const { data: { session } } = await supabase.auth.getSession();
      if (!session || session.user.id !== userId) {
        return null;
      }

      const { data: newProfile, error: createError } = await supabase
        .from('users_profile')
        .insert({
          id: userId,
          display_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || null,
          locale: session.user.user_metadata?.locale || null,
        })
        .select()
        .single();

      if (createError) {
        // If duplicate, try fetching again (trigger may have created it)
        if (createError.code === '23505') {
          const { data: retryData } = await supabase
            .from('users_profile')
            .select('*')
            .eq('id', userId)
            .single();
          return retryData as UserProfile | null;
        }
        return null;
      }

      return newProfile as UserProfile;
    } catch (err) {
      return null;
    }
  }, []);

  // Initialize auth state on mount
  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (!isMounted) return;

        if (error) {
          setState({ user: null, profile: null, session: null, loading: false, error });
          return;
        }

        if (session?.user) {
          const profile = await fetchProfile(session.user.id);
          if (!isMounted) return;
          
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
      } catch (err) {
        if (!isMounted) return;
        setState({ 
          user: null, 
          profile: null, 
          session: null, 
          loading: false, 
          error: err instanceof Error ? { message: err.message } as AuthError : null 
        });
      }
    };

    initializeAuth();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!isMounted) return;

        if (event === 'SIGNED_IN' && session?.user) {
          // Check if this is the same user and session to avoid unnecessary updates
          setState(prev => {
            if (prev.user?.id === session.user.id && prev.session?.access_token === session.access_token && prev.profile) {
              return prev; // No change needed
            }
            return prev; // Will update below
          });

          // Fetch profile and update state
          const profile = await fetchProfile(session.user.id);
          if (!isMounted) return;

          setState(prev => {
            // Only update if this is still the current session
            if (prev.session?.access_token === session.access_token || !prev.session) {
              return {
                user: session.user,
                profile,
                session,
                loading: false,
                error: null,
              };
            }
            return prev;
          });
        } else if (event === 'SIGNED_OUT') {
          setState(prev => {
            // Only clear if we don't have a valid session
            if (!prev.session || prev.session.access_token === session?.access_token) {
              return {
                user: null,
                profile: null,
                session: null,
                loading: false,
                error: null,
              };
            }
            return prev;
          });
        } else if (event === 'TOKEN_REFRESHED' && session) {
          setState(prev => {
            // Only update if this is the current session
            if (prev.session && prev.user?.id === session.user?.id) {
              return { ...prev, session };
            }
            return prev;
          });
        } else if (event === 'USER_UPDATED' && session?.user) {
          setState(prev => {
            // Only update if this is the current user
            if (prev.user?.id === session.user.id) {
              return { 
                ...prev, 
                user: session.user,
                session 
              };
            }
            return prev;
          });
        }
      }
    );

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      // Clear existing sessions before signing in - ensure it completes
      await clearExistingSessions();
      
      // Double-check session is cleared
      const { data: { session: checkSession } } = await supabase.auth.getSession();
      if (checkSession) {
        // Force clear one more time
        await supabase.auth.signOut();
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      if (data?.user && data?.session) {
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
    } catch (err) {
      const error = err instanceof Error ? { message: err.message } as AuthError : { message: 'Sign in failed' } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, [fetchProfile, clearExistingSessions]);

  const signUpWithEmail = useCallback(async (
    email: string, 
    password: string,
    metadata?: { full_name?: string; locale?: string }
  ) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      // Clear existing sessions before signing up - ensure it completes
      await clearExistingSessions();
      
      // Double-check session is cleared
      const { data: { session: checkSession } } = await supabase.auth.getSession();
      if (checkSession) {
        // Force clear one more time
        await supabase.auth.signOut();
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: `${APP_URL}/auth/callback`,
        },
      });

      if (error) {
        // Enhance error messages for SMTP issues
        if (error.code === 'unexpected_failure' || error.message?.includes('500')) {
          error.message = 'Unable to send confirmation email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      // If session exists, user is logged in immediately
      if (data?.session && data?.user) {
        const profile = await fetchProfile(data.user.id);
        setState({
          user: data.user,
          profile,
          session: data.session,
          loading: false,
          error: null,
        });
      } else {
        setState(prev => ({ ...prev, error: null, loading: false }));
      }

      return { data };
    } catch (err: any) {
      let errorMessage = 'Signup failed';
      if (err instanceof Error) {
        errorMessage = err.message.includes('Failed to fetch') 
          ? 'Network error: Unable to connect to authentication service.'
          : err.message;
      }
      const error = { message: errorMessage } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, [fetchProfile, clearExistingSessions]);

  const signInWithOAuth = useCallback(async (provider: 'google' | 'github' | 'discord') => {
    await clearExistingSessions();
    
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${APP_URL}/auth/callback`,
      },
    });

    if (error) {
      setState(prev => ({ ...prev, error }));
    }
    return error ? { error } : { data };
  }, [clearExistingSessions]);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    
    // Clear localStorage
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('sb-') || key.includes('supabase') || key.includes('auth'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch (e) {
      // Ignore errors
    }

    // Clear sessionStorage
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && (key.includes('auth') || key.includes('token') || key.includes('session'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => sessionStorage.removeItem(key));
    } catch (e) {
      // Ignore errors
    }

    setState({
      user: null,
      profile: null,
      session: null,
      loading: false,
      error: error || null,
    });

    return error ? { error } : {};
  }, []);

  const updateProfile = useCallback(async (updates: Partial<UserProfile>) => {
    if (!state.user) return { error: new Error('Not authenticated') as AuthError };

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
        redirectTo: `${APP_URL}/auth/callback`,
      });

      if (error) {
        if (error.code === 'unexpected_failure' || error.message?.includes('500')) {
          error.message = 'Unable to send password reset email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      setState(prev => ({ ...prev, error: null, loading: false }));
      return { data: { success: true } };
    } catch (err: any) {
      const error = { message: err instanceof Error ? err.message : 'Failed to send password reset email' } as AuthError;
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
      const error = { message: err instanceof Error ? err.message : 'Failed to update password' } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  const resendConfirmationEmail = useCallback(async (email: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${APP_URL}/auth/callback`,
        },
      });

      if (error) {
        if (error.code === 'unexpected_failure' || error.message?.includes('500')) {
          error.message = 'Unable to send confirmation email. Please configure SMTP in Supabase Dashboard → Settings → Auth → SMTP Settings.';
        }
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      setState(prev => ({ ...prev, error: null, loading: false }));
      return { data: { success: true } };
    } catch (err: any) {
      const error = { message: err instanceof Error ? err.message : 'Failed to resend confirmation email' } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, []);

  const verifyOtp = useCallback(async (email: string, token: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      });

      if (error) {
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      // If session exists, user is verified and logged in
      if (data?.session && data?.user) {
        const profile = await fetchProfile(data.user.id);
        setState({
          user: data.user,
          profile,
          session: data.session,
          loading: false,
          error: null,
        });
      } else {
        setState(prev => ({ ...prev, error: null, loading: false }));
      }

      return { data };
    } catch (err: any) {
      const error = { message: err instanceof Error ? err.message : 'Failed to verify code' } as AuthError;
      setState(prev => ({ ...prev, error, loading: false }));
      return { error };
    }
  }, [fetchProfile]);

  const validateSession = useCallback(async (_silent = false) => {
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        setState(prev => {
          if (prev.user && prev.session) {
            return { ...prev, error: sessionError };
          }
          return { 
            ...prev, 
            user: null, 
            profile: null, 
            session: null, 
            error: sessionError 
          };
        });
        return false;
      }

      if (!session?.user) {
        setState(prev => {
          if (prev.user && prev.session) {
            return { ...prev, session: null, error: null };
          }
          return { 
            ...prev, 
            user: null, 
            profile: null, 
            session: null, 
            error: null 
          };
        });
        return false;
      }

      // Validate token
      const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token);
      
      if (userError || !user) {
        await supabase.auth.signOut();
        setState({
          user: null,
          profile: null,
          session: null,
          loading: false,
          error: userError || ({ message: 'Invalid token' } as AuthError),
        });
        return false;
      }

      // Check if state needs updating
      setState(prev => {
        if (prev.user?.id === user.id && 
            prev.session?.access_token === session.access_token &&
            prev.profile) {
          return prev; // No update needed
        }

        // Need to update - fetch profile if user changed
        if (prev.user?.id !== user.id || !prev.profile) {
          fetchProfile(user.id).then(profile => {
            setState(prevState => {
              if (prevState.user?.id === user.id) {
                return {
                  ...prevState,
                  user,
                  profile,
                  session,
                  loading: false,
                  error: null,
                };
              }
              return prevState;
            });
          }).catch(() => {
            setState(prevState => {
              if (prevState.user?.id === user.id) {
                return {
                  ...prevState,
                  user,
                  profile: null,
                  session,
                  loading: false,
                  error: null,
                };
              }
              return prevState;
            });
          });
        }

        // Return updated state immediately
        return {
          ...prev,
          user: prev.user || user,
          session,
          loading: false,
          error: null,
        };
      });

      return true;
    } catch (err) {
      const error = err instanceof Error 
        ? ({ message: err.message } as AuthError)
        : ({ message: 'Session validation failed' } as AuthError);
      setState(prev => ({ ...prev, error }));
      return false;
    }
  }, [fetchProfile]);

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
    verifyOtp,
    validateSession,
  };
}
