import { useState, useEffect, useCallback, useRef } from 'react';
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

  const fetchProfile = useCallback(async (userId: string) => {
    console.log('👤 fetchProfile called for user:', userId);
    
    try {
      // First, try to fetch existing profile with timeout
      const profilePromise = supabase
        .from('users_profile')
        .select('*')
        .eq('id', userId)
        .single();

      const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) => {
        setTimeout(() => {
          resolve({ data: null, error: { message: 'Profile fetch timeout' } });
        }, 5000);
      });

      const result = await Promise.race([profilePromise, timeoutPromise]);
      const { data, error } = result;

      // If profile exists, return it
      if (data && !error) {
        console.log('✅ Profile found:', data.id);
        return data as UserProfile;
      }

      if (error && !error.message.includes('timeout')) {
        console.warn('⚠️ Profile not found, will try to create:', error.message);
      }

      // If profile doesn't exist, try to create it (non-blocking)
      // But only if we have a valid session - otherwise the database trigger will handle it
      try {
        // Check if we have a valid session first
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
          console.log('ℹ️ No session available, profile will be created by database trigger');
          return null;
        }

        // Get user info from the session (more reliable than getUser)
        const user = session.user;
        
        if (!user || user.id !== userId) {
          console.warn('⚠️ User ID mismatch or user not in session');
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
          if (createError.message?.includes('duplicate') || createError.message?.includes('already exists') || createError.code === '23505') {
            console.log('🔄 Profile might exist, retrying fetch...');
            const { data: retryData } = await supabase
              .from('users_profile')
              .select('*')
              .eq('id', userId)
              .single();
            if (retryData) {
              console.log('✅ Profile found on retry:', retryData.id);
              return retryData as UserProfile;
            }
          }
          console.warn('⚠️ Error creating user profile (non-blocking):', createError.message);
          return null;
        }

        console.log('✅ Profile created:', newProfile.id);
        return newProfile as UserProfile;
      } catch (err) {
        console.warn('⚠️ Error in profile creation (non-blocking):', err);
        return null;
      }
    } catch (err) {
      console.error('❌ Error in fetchProfile:', err);
      return null;
    }
  }, []);

  // Track processing to prevent duplicate handling of SIGNED_IN events
  const processingUserIdRef = useRef<string | null>(null);
  // Track current user ID to prevent duplicate SIGNED_IN events
  const currentUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (!isMounted) return;

        if (error) {
          console.error('❌ Error getting session on init:', error);
          setState({ user: null, profile: null, session: null, loading: false, error });
          return;
        }

        if (session?.user) {
          console.log('✅ Session found on init, user:', session.user.id);
          const userId = session.user.id;
          currentUserIdRef.current = userId; // Set ref to prevent duplicate SIGNED_IN events
          const profile = await fetchProfile(userId);
          if (!isMounted) return;
          setState({
            user: session.user,
            profile,
            session,
            loading: false,
            error: null,
          });
          console.log('✅ Auth state initialized with session');
        } else {
          console.log('ℹ️ No session found on init');
          setState({ user: null, profile: null, session: null, loading: false, error: null });
        }
      } catch (err) {
        console.error('❌ Error in initAuth:', err);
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

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!isMounted) return;
        
        console.log('🔄 Auth state changed:', { event, hasSession: !!session, userId: session?.user?.id });
        
        if (event === 'SIGNED_IN' && session?.user) {
          const userId = session.user.id;
          
          // CRITICAL: Check refs FIRST before any processing to prevent infinite loops
          // If we already have this user set, skip entirely
          if (currentUserIdRef.current === userId) {
            // Check if session token is the same
            setState(prev => {
              if (prev.user?.id === userId && prev.session?.access_token === session.access_token) {
                console.log('⏭️ SIGNED_IN event for same user and session - already set, skipping');
                return prev; // No change needed
              }
              // Session token changed, update it
              if (prev.user?.id === userId) {
                console.log('⏭️ SIGNED_IN event for same user, updating session only');
                return { ...prev, session };
              }
              return prev;
            });
            return; // Skip processing
          }
          
          // Prevent duplicate processing - check if we're already processing this user
          if (processingUserIdRef.current === userId) {
            console.log('⏭️ SIGNED_IN event already being processed for user:', userId, '- skipping');
            return;
          }
          
          // Set flags immediately to prevent concurrent processing
          processingUserIdRef.current = userId;
          currentUserIdRef.current = userId;
          
          // New user - update state immediately with user
          console.log('✅ SIGNED_IN event detected for new user, setting user immediately, will fetch profile...');
          setState(prev => ({
            ...prev,
            user: session.user,
            session,
            loading: false,
            error: null,
          }));
          
          // Fetch profile asynchronously
          try {
            console.log('👤 Fetching profile for user:', userId);
            const profile = await fetchProfile(userId);
            if (!isMounted) {
              processingUserIdRef.current = null;
              return;
            }
            
            setState(prev => {
              // Only update if this is still the current user
              if (prev.user?.id === userId) {
                console.log('✅ Profile fetched, updating auth state');
                return {
                  ...prev,
                  profile,
                };
              }
              return prev;
            });
            console.log('✅ Auth state fully updated from SIGNED_IN event');
          } catch (err) {
            console.error('⚠️ Error fetching profile in SIGNED_IN:', err);
            if (!isMounted) {
              processingUserIdRef.current = null;
              return;
            }
            // Profile fetch failed, but user is already set
            setState(prev => {
              if (prev.user?.id === userId) {
                return {
                  ...prev,
                  profile: null,
                };
              }
              return prev;
            });
          } finally {
            // Clear processing flag (but keep currentUserIdRef set)
            processingUserIdRef.current = null;
          }
        } else if (event === 'SIGNED_OUT') {
          console.log('👋 SIGNED_OUT event detected');
          processingUserIdRef.current = null;
          currentUserIdRef.current = null;
          setState({
            user: null,
            profile: null,
            session: null,
            loading: false,
            error: null,
          });
        } else if (event === 'TOKEN_REFRESHED' && session) {
          console.log('🔄 TOKEN_REFRESHED event detected');
          setState(prev => ({ ...prev, session }));
        } else if (event === 'USER_UPDATED' && session?.user) {
          console.log('🔄 USER_UPDATED event detected');
          setState(prev => ({ 
            ...prev, 
            user: session.user,
            session 
          }));
        }
      }
    );

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    console.log('🔐 signInWithEmail called', { email });
    setState(prev => ({ ...prev, loading: true, error: null }));
    
    try {
      console.log('📤 Calling supabase.auth.signInWithPassword...');
      console.log('⏱️ Starting signInWithPassword at:', new Date().toISOString());
      
      const signInStartTime = Date.now();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      const signInDuration = Date.now() - signInStartTime;
      
      console.log('⏱️ signInWithPassword completed in:', signInDuration, 'ms');
      console.log('📦 Supabase signIn response:', { 
        hasData: !!data, 
        hasError: !!error, 
        hasUser: !!data?.user, 
        hasSession: !!data?.session,
        errorMessage: error?.message,
        errorStatus: error?.status,
        errorName: error?.name,
        fullError: error ? JSON.stringify(error, null, 2) : null,
        userId: data?.user?.id,
        sessionId: data?.session?.access_token ? 'present' : 'missing'
      });

      if (error) {
        console.error('❌ Sign in error:', error);
        setState(prev => ({ ...prev, error, loading: false }));
        return { error };
      }

      // Wait for session to be available and fetch profile
      if (data?.user) {
        const userId = data.user.id;
        currentUserIdRef.current = userId; // Set ref to prevent duplicate SIGNED_IN events
        console.log('✅ User authenticated, fetching profile...', userId);
        try {
          const profile = await fetchProfile(userId);
          console.log('✅ Profile fetched:', { hasProfile: !!profile });
          setState({
            user: data.user,
            profile,
            session: data.session,
            loading: false,
            error: null,
          });
          console.log('✅ Auth state updated successfully');
        } catch (profileError) {
          console.error('⚠️ Error fetching profile (non-blocking):', profileError);
          // Don't block login if profile fetch fails
          setState({
            user: data.user,
            profile: null,
            session: data.session,
            loading: false,
            error: null,
          });
          console.log('✅ Auth state updated (without profile)');
        }
      } else {
        console.warn('⚠️ No user in sign in response');
        setState(prev => ({ ...prev, loading: false }));
      }

      console.log('✅ signInWithEmail completed, returning data');
      return { data };
    } catch (err) {
      console.error('❌ Sign in exception:', err);
      const error = err instanceof Error ? err : new Error('Sign in failed');
      setState(prev => ({ ...prev, error: { message: error.message } as any, loading: false }));
      return { error: { message: error.message } as any };
    }
  }, [fetchProfile]);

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
          emailRedirectTo: `${APP_URL}/auth/callback`,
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

      // If we have a session, update auth state immediately (user is logged in)
      if (data?.session && data?.user) {
        const userId = data.user.id;
        currentUserIdRef.current = userId; // Set ref to prevent duplicate SIGNED_IN events
        console.log('✅ Signup successful with session, updating auth state...');
        const profile = await fetchProfile(userId);
        setState({
          user: data.user,
          profile,
          session: data.session,
          loading: false,
          error: null,
        });
        console.log('✅ Auth state updated after signup');
      } else {
        // No session (email confirmation required) - just reset loading state
        setState(prev => ({ ...prev, error: null, loading: false }));
      }

      // If user was created successfully, try to create their profile asynchronously
      // Note: Profile creation is non-blocking - we don't wait for it to complete
      // The database trigger should handle profile creation automatically
      if (data?.user) {
        const userId = data.user.id;
        const userEmail = data.user.email;
        // Attempt to create profile asynchronously (fire-and-forget)
        // The database trigger will create it automatically, but we try here as a backup
        // Only try if we have a session (user is authenticated)
        if (data.session) {
          (async () => {
            try {
              const { error: profileError } = await supabase
                .from('users_profile')
                .insert({
                  id: userId,
                  display_name: metadata?.full_name || userEmail?.split('@')[0] || null,
                  locale: metadata?.locale || null,
                });

              if (profileError) {
                // Ignore duplicate/conflict errors (trigger already created it)
                if (profileError.message?.includes('duplicate') || 
                    profileError.message?.includes('already exists') ||
                    profileError.code === '23505') {
                  console.debug('Profile already exists (created by trigger)');
                } else if (profileError.code === '42501' || profileError.message?.includes('permission denied') || profileError.message?.includes('403')) {
                  // RLS policy blocking - trigger will handle it
                  console.debug('Profile creation blocked by RLS (trigger will handle it)');
                } else {
                  // Only log unexpected errors
                  console.warn('Error creating user profile during signup (non-critical):', profileError);
                }
              } else {
                // Profile created successfully, update state
                const updatedProfile = await fetchProfile(userId);
                setState(prev => ({ ...prev, profile: updatedProfile }));
              }
            } catch (profileErr) {
              // Silently fail - profile will be created by database trigger or on first login
              console.debug('Profile creation deferred (will be created by trigger or on login)');
            }
          })();
        } else {
          // No session yet - trigger will handle profile creation
          console.debug('No session yet, profile will be created by database trigger');
        }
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
  }, [fetchProfile]); // Added fetchProfile to dependencies

  const signInWithOAuth = useCallback(async (provider: 'google' | 'github' | 'discord') => {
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
  }, []);

  const validateSession = useCallback(async (silent = false) => {
    if (!silent) {
      console.log('🔍 Validating session...');
    }
    try {
      // Get current session
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.warn('⚠️ Session validation error:', sessionError);
        // Only clear state if we're sure there's no valid session
        setState(prev => {
          // If we had a user and session before, keep it (might be network error)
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

      // If no session, clear state appropriately
      if (!session?.user) {
        if (!silent) {
          console.log('ℹ️ No session found during validation');
        }
        setState(prev => {
          // If we had a user before, don't clear it immediately (might be temporary)
          // Only clear if we're sure there's no session
          if (prev.user && prev.session) {
            // Keep user state temporarily, just clear session
            return { 
              ...prev, 
              session: null, 
              error: null 
            };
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

      // Validate token by getting user
      const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token);
      
      if (userError || !user) {
        console.warn('⚠️ Token validation failed:', userError);
        // Token is invalid, clear session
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

      // Token is valid, update state if needed
      // Use functional setState to always get latest state
      // Only update if there's an actual change to avoid triggering unnecessary events
      setState(prev => {
        const currentUserId = prev.user?.id;
        const currentSessionToken = prev.session?.access_token;
        const needsProfileUpdate = currentUserId !== user.id;
        const needsSessionUpdate = currentSessionToken !== session.access_token;
        const needsUserRestore = !prev.user && user;

        // If everything matches, no update needed
        if (prev.user?.id === user.id && 
            prev.session?.access_token === session.access_token &&
            prev.profile) {
          if (!silent) {
            console.log('ℹ️ Session validated - no state changes needed');
          }
          return prev;
        }

        // Determine what needs updating
        if (needsProfileUpdate || needsUserRestore) {
          // Need to fetch profile - return current state, will update after fetch
          return prev;
        } else if (needsSessionUpdate) {
          // Just update session, preserve user and profile
          return { 
            ...prev, 
            session,
            user: prev.user || user,
            profile: prev.profile || null
          };
        } else if (!prev.user && user) {
          // Safety check: user exists in session but not in state
          // Return current state, will update after profile fetch
          return prev;
        }
        
        // No changes needed
        return prev;
      });

      // Check if we need to fetch profile and update
      setState(prev => {
        const currentUserId = prev.user?.id;
        const needsProfileUpdate = currentUserId !== user.id;
        const needsUserRestore = !prev.user && user;
        
        if (needsProfileUpdate || needsUserRestore) {
          // Fetch profile asynchronously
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
          }).catch(err => {
            console.error('⚠️ Error fetching profile in validateSession:', err);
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
        return prev;
      });

      if (!silent) {
        console.log('✅ Session validated successfully');
      }
      return true;
    } catch (err) {
      console.error('❌ Error validating session:', err);
      const error = err instanceof Error 
        ? ({ message: err.message } as AuthError)
        : ({ message: 'Session validation failed' } as AuthError);
      setState(prev => ({ 
        ...prev, 
        error
      }));
      return false;
    }
  }, [fetchProfile]); // Removed state.user from dependencies to prevent recreation

  const signOut = useCallback(async () => {
    // Sign out from Supabase (clears Supabase session)
    const { error } = await supabase.auth.signOut();
    
    // Clear all Supabase-related localStorage items
    // Supabase stores session data with keys like: sb-<project-ref>-auth-token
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
      console.warn('Error clearing localStorage:', e);
    }

    // Clear all sessionStorage items related to auth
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
      console.warn('Error clearing sessionStorage:', e);
    }

    // Clear auth state immediately
    setState({
      user: null,
      profile: null,
      session: null,
      loading: false,
      error: error || null,
    });

    if (error) {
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
        redirectTo: `${APP_URL}/auth/callback`,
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
    validateSession,
  };
}
