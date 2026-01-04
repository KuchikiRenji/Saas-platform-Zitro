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
      console.log('🧹 Starting session cleanup...');
      
      // Step 1: Sign out any existing session
      try {
        const { data: { session: existingSession } } = await supabase.auth.getSession();
        if (existingSession) {
          console.log('🔐 Signing out existing session...');
          await supabase.auth.signOut();
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      } catch (err) {
        console.warn('⚠️ Sign out failed, continuing with storage clear:', err);
      }
      
      // Step 2: Clear ALL localStorage keys - very aggressive
      try {
        console.log('🗑️ Clearing localStorage...');
        const allLocalKeys = Object.keys(localStorage);
        let clearedCount = 0;
        
        allLocalKeys.forEach(key => {
          if (key) {
            const lowerKey = key.toLowerCase();
            // Very broad matching to catch all possible auth-related keys
            if (
              key.startsWith('sb-') || 
              lowerKey.includes('supabase') || 
              lowerKey.includes('auth') ||
              lowerKey.includes('token') ||
              lowerKey.includes('session') ||
              lowerKey.includes('user') ||
              lowerKey.includes('profile') ||
              lowerKey.includes('credits') ||
              lowerKey.includes('subscription') ||
              key.includes('edmmbwiifjmruhzvlgnh') ||
              key.includes('zitro')
            ) {
              try {
                localStorage.removeItem(key);
                clearedCount++;
              } catch (e) {
                // Ignore individual errors
              }
            }
          }
        });
        console.log(`✅ Cleared ${clearedCount} localStorage keys`);
        
        // Force clear known Supabase patterns
        const supabasePatterns = [
          'sb-edmmbwiifjmruhzvlgnh-auth-token',
          'sb-edmmbwiifjmruhzvlgnh-auth-token-code-verifier',
          'supabase.auth.token',
        ];
        supabasePatterns.forEach(pattern => {
          try {
            if (localStorage.getItem(pattern)) {
              localStorage.removeItem(pattern);
              console.log(`✅ Cleared pattern: ${pattern}`);
            }
          } catch (e) {
            // Ignore
          }
        });
      } catch (err) {
        console.warn('⚠️ localStorage clear error:', err);
      }
      
      // Step 3: Clear sessionStorage
      try {
        console.log('🗑️ Clearing sessionStorage...');
        const allSessionKeys = Object.keys(sessionStorage);
        let clearedCount = 0;
        
        allSessionKeys.forEach(key => {
          if (key) {
            const lowerKey = key.toLowerCase();
            if (
              lowerKey.includes('auth') || 
              lowerKey.includes('token') || 
              lowerKey.includes('session') ||
              lowerKey.includes('user') ||
              lowerKey.includes('profile') ||
              key === 'zitro_sid' ||
              key.startsWith('sb-')
            ) {
              try {
                sessionStorage.removeItem(key);
                clearedCount++;
              } catch (e) {
                // Ignore
              }
            }
          }
        });
        console.log(`✅ Cleared ${clearedCount} sessionStorage keys`);
      } catch (err) {
        console.warn('⚠️ sessionStorage clear error:', err);
      }
      
      // Step 4: Verify and force clear if needed
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          console.log('⚠️ Session still exists, forcing clear...');
          await supabase.auth.signOut();
          // Clear all Supabase keys one more time
          const allKeys = Object.keys(localStorage);
          allKeys.forEach(key => {
            if (key.startsWith('sb-') || 
                key.toLowerCase().includes('supabase') || 
                key.toLowerCase().includes('auth') || 
                key.toLowerCase().includes('token')) {
              try {
                localStorage.removeItem(key);
              } catch (e) {
                // Ignore
              }
            }
          });
          await new Promise(resolve => setTimeout(resolve, 300));
        } else {
          console.log('✅ Session successfully cleared');
        }
      } catch (err) {
        console.warn('⚠️ Verification error:', err);
      }
    } catch (err) {
      console.error('❌ Session cleanup error:', err);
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
        // Check if there's a valid session
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (!isMounted) return;

        if (error) {
          console.log('⚠️ Session check error on init:', error.message);
          // Clear any stale data
          try {
            await supabase.auth.signOut();
          } catch (e) {
            // Ignore
          }
          setState({ user: null, profile: null, session: null, loading: false, error });
          return;
        }

        if (session?.user) {
          // Validate the session token
          try {
            const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token);
            if (userError || !user) {
              console.log('⚠️ Invalid session token, clearing...');
              await supabase.auth.signOut();
              setState({ user: null, profile: null, session: null, loading: false, error: null });
              return;
            }
            
            // Session is valid, fetch profile
            const profile = await fetchProfile(session.user.id);
            if (!isMounted) return;
            
            setState({
              user: session.user,
              profile,
              session,
              loading: false,
              error: null,
            });
          } catch (validateErr) {
            console.warn('⚠️ Session validation failed:', validateErr);
            await supabase.auth.signOut();
            setState({ user: null, profile: null, session: null, loading: false, error: null });
          }
        } else {
          setState({ user: null, profile: null, session: null, loading: false, error: null });
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('❌ Auth initialization error:', err);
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
    console.log('🔐 signInWithEmail called with email:', email);
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      // Clear existing sessions before signing in - ensure it completes
      console.log('🧹 Clearing existing sessions...');
      await clearExistingSessions();
      
      // Double-check session is cleared
      const { data: { session: checkSession } } = await supabase.auth.getSession();
      if (checkSession) {
        console.log('⚠️ Session still exists after clear, forcing sign out...');
        // Force clear one more time
        await supabase.auth.signOut();
        // Clear localStorage one more time
        const allKeys = Object.keys(localStorage);
        allKeys.forEach(key => {
          if (key.startsWith('sb-') || 
              key.toLowerCase().includes('supabase') || 
              key.toLowerCase().includes('auth') ||
              key.toLowerCase().includes('token')) {
            try {
              localStorage.removeItem(key);
            } catch (e) {
              // Ignore
            }
          }
        });
        await new Promise(resolve => setTimeout(resolve, 200));
      } else {
        console.log('✅ Session cleared successfully');
      }
      
      console.log('📡 Attempting Supabase signInWithPassword...');
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error('❌ Sign in error:', error.message, error);
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      if (data?.user && data?.session) {
        console.log('✅ Sign in successful, user:', data.user.id);
        console.log('📦 Session token exists:', !!data.session.access_token);
        const profile = await fetchProfile(data.user.id);
        console.log('👤 Profile fetched:', profile ? 'success' : 'failed');
        setState({
          user: data.user,
          profile,
          session: data.session,
          loading: false,
          error: null,
        });
        console.log('✅ State updated with user and session');
      } else {
        console.warn('⚠️ Sign in response missing user or session');
        setState(prev => ({ ...prev, loading: false }));
      }

      return { data };
    } catch (err) {
      console.error('❌ Sign in exception:', err);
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
