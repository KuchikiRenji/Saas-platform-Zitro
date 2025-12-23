import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { EMAIL_REGEX, MIN_PASSWORD_LENGTH } from '../../../constants/validation';
import { useTranslation } from '../../../hooks/useTranslation';
import { useAuth } from '../../../hooks/useAuth';
import { supabase } from '../../../lib/supabase';
import { AuthBackground } from './AuthBackground';

interface LoginProps {
  onBack: () => void;
  onSuccess: () => void;
  onNavigateToSignup: () => void;
  onNavigateToForgotPassword: () => void;
}

export const Login = ({ onBack, onSuccess, onNavigateToSignup, onNavigateToForgotPassword }: LoginProps) => {
  const { t } = useTranslation();
  const { signInWithEmail, resendConfirmationEmail, user, loading: authLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [emailResent, setEmailResent] = useState(false);
  const loginSuccessRef = useRef(false);

  // Watch for user to become available after successful login
  useEffect(() => {
    console.log('👀 Login useEffect triggered:', { 
      loginSuccessRef: loginSuccessRef.current, 
      hasUser: !!user, 
      authLoading,
      userId: user?.id,
      isLoading
    });
    
    // Navigate if user becomes available and we're in loading state (login in progress)
    // This catches when onAuthStateChange updates the user state
    if (user && !authLoading && isLoading) {
      console.log('✅ User available during login (from auth state change), navigating immediately...');
      loginSuccessRef.current = false;
      setIsLoading(false);
      // Use setTimeout to ensure state updates are processed
      setTimeout(() => {
        console.log('🚀 Calling onSuccess()...');
        try {
          onSuccess();
          console.log('✅ onSuccess() called successfully');
        } catch (err) {
          console.error('❌ Error calling onSuccess():', err);
        }
      }, 100);
    } else if (loginSuccessRef.current && user && !authLoading) {
      console.log('✅ User available (from loginSuccessRef), navigating...');
      loginSuccessRef.current = false;
      setIsLoading(false);
      setTimeout(() => {
        console.log('🚀 Calling onSuccess()...');
        try {
          onSuccess();
          console.log('✅ onSuccess() called successfully');
        } catch (err) {
          console.error('❌ Error calling onSuccess():', err);
        }
      }, 100);
    }
  }, [user, authLoading, onSuccess, isLoading]);

  // Also listen directly to auth state changes as a backup
  useEffect(() => {
    if (!isLoading) return; // Only listen during login
    
    console.log('👂 Setting up direct auth state listener...');
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('🔔 Direct auth state change in Login component:', { event, hasSession: !!session, userId: session?.user?.id });
        
        if (event === 'SIGNED_IN' && session?.user && isLoading) {
          console.log('✅ SIGNED_IN detected in Login component, navigating...');
          setIsLoading(false);
          loginSuccessRef.current = false;
          setTimeout(() => {
            console.log('🚀 Calling onSuccess() from auth state listener...');
            try {
              onSuccess();
              console.log('✅ onSuccess() called successfully from listener');
            } catch (err) {
              console.error('❌ Error calling onSuccess() from listener:', err);
            }
          }, 100);
        }
      }
    );

    return () => {
      console.log('🧹 Cleaning up auth state listener');
      subscription.unsubscribe();
    };
  }, [isLoading, onSuccess]);

  const emailErrorId = errors.email ? 'login-email-error' : undefined;
  const passwordErrorId = errors.password ? 'login-password-error' : undefined;

  const validateForm = (): boolean => {
    const newErrors: { email?: string; password?: string } = {};

    if (!email) {
      newErrors.email = t('auth.emailRequired');
    } else if (!EMAIL_REGEX.test(email)) {
      newErrors.email = t('auth.invalidEmail');
    }

    if (!password) {
      newErrors.password = t('auth.passwordRequired');
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      newErrors.password = t('auth.passwordMinLength');
    }

    setErrors(newErrors);
    return !newErrors.email && !newErrors.password;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('🔵 Login form submitted');
    
    if (!validateForm()) {
      console.warn('⚠️ Form validation failed');
      return;
    }

    setIsLoading(true);
    setErrors({});
    loginSuccessRef.current = false;

    try {
      console.log('📡 Attempting to sign in...', { email });
      const { data, error } = await signInWithEmail(email, password);
      console.log('📦 Sign in response:', { hasData: !!data, hasError: !!error, error: error?.message });

      if (error) {
        console.error('❌ Login error:', error);
        console.error('❌ Error details:', {
          message: error.message,
          status: error.status,
          name: error.name,
          fullError: JSON.stringify(error, null, 2)
        });
        setIsLoading(false);
        loginSuccessRef.current = false;
        
        const errorMessage = error.message || 'Login failed';
        if (errorMessage.includes('Invalid login credentials') || errorMessage.includes('Invalid login')) {
          setErrors({ general: t('auth.invalidCredentials') });
        } else if (errorMessage.includes('Email not confirmed') || errorMessage.includes('email_not_confirmed')) {
          setErrors({ general: t('auth.emailNotConfirmed') });
        } else {
          setErrors({ general: errorMessage });
        }
        return;
      }

      // Mark that login was successful
      console.log('✅ Login successful, waiting for user state...', { 
        hasData: !!data, 
        hasUser: !!data?.user,
        userId: data?.user?.id,
        currentUser: !!user,
        authLoading
      });
      
      // Mark login as in progress - useEffect will handle navigation when user becomes available
      loginSuccessRef.current = true;
      
      // The useEffect will detect when user becomes available and call onSuccess()
      // Set a fallback timeout in case user state doesn't update
      setTimeout(() => {
        if (loginSuccessRef.current && isLoading) {
          console.warn('⚠️ Fallback: Forcing navigation after 3 seconds...');
          setIsLoading(false);
          loginSuccessRef.current = false;
          onSuccess();
        }
      }, 3000);
    } catch (error) {
      console.error('❌ Login exception:', error);
      setIsLoading(false);
      loginSuccessRef.current = false;
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        setErrors({ general: 'Network Error: Please check your internet connection or Supabase configuration.' });
      } else {
        setErrors({ general: error instanceof Error ? error.message : 'An unexpected error occurred.' });
      }
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
  };

  const handleResendConfirmation = async () => {
    if (!email || !EMAIL_REGEX.test(email)) {
      setErrors({ email: t('auth.emailRequired') });
      return;
    }

    setIsResendingEmail(true);
    setEmailResent(false);
    setErrors({});

    try {
      const { error } = await resendConfirmationEmail(email);
      if (error) {
        setErrors({ general: error.message });
      } else {
        setEmailResent(true);
        setErrors({});
      }
    } catch (error) {
      setErrors({ general: error instanceof Error ? error.message : 'Failed to resend confirmation email' });
    } finally {
      setIsResendingEmail(false);
    }
  };

  const isEmailNotConfirmed = errors.general?.includes('not confirmed') || errors.general?.includes('Email not confirmed');

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text-primary)] flex items-center justify-center px-6 py-12 relative overflow-hidden">
      <AuthBackground />

      <button
        onClick={onBack}
        className="fixed top-6 left-6 z-50 p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-default)] hover:bg-[var(--color-surface-highlight)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)]"
        type="button"
        aria-label={t('common.back')}
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" />
      </button>

      <main className="relative z-10 w-full max-w-md">
        <header className="text-center mb-8">
          <img
            src="/678.svg"
            alt={t('landing.logoAlt')}
            className="mx-auto w-20 h-20 rounded-2xl mb-4"
            width={80}
            height={80}
            decoding="async"
          />
          <h1 className="text-4xl font-black mb-2 tracking-tight">{t('auth.welcomeBack')}</h1>
          <p className="text-[var(--color-text-secondary)]">{t('auth.loginToContinue')}</p>
        </header>

        <section
          className="bg-[var(--color-surface)] border border-[var(--color-border-default)] rounded-2xl p-8 md:backdrop-blur-xl"
          role="main"
          aria-label={t('auth.loginToAccount')}
        >
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {errors.general && (
              <div role="alert" className="p-3 rounded-xl bg-[var(--color-brand-error)]/10 border border-[var(--color-brand-error)]/20">
                <p className="text-sm text-[var(--color-brand-error)]">{errors.general}</p>
                {isEmailNotConfirmed && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      disabled={isResendingEmail || emailResent}
                      className="text-sm text-[var(--color-brand-primary)] hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isResendingEmail ? 'Resending...' : emailResent ? 'Email sent! Check your inbox.' : 'Resend confirmation email'}
                    </button>
                  </div>
                )}
              </div>
            )}
            {emailResent && !errors.general && (
              <div role="alert" className="p-3 rounded-xl bg-green-500/10 border border-green-500/20">
                <p className="text-sm text-green-500">Confirmation email sent! Please check your inbox.</p>
              </div>
            )}
            <fieldset className="space-y-6">
              <legend className="sr-only">{t('auth.accountCredentials')}</legend>

              <div>
                <label htmlFor="email" className="block text-sm font-medium mb-2 text-[var(--color-text-primary)]">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-text-secondary)]" aria-hidden="true" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-[var(--color-surface-dark)] border border-[var(--color-border-default)] rounded-xl text-[var(--color-text-primary)] placeholder:text-[color-mix(in-srgb,var(--color-text-primary),40%_transparent)] focus:border-[var(--color-brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)] transition-colors"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={emailErrorId}
                    aria-required="true"
                    placeholder={t('auth.enterEmailExample')}
                    autoComplete="email"
                  />
                </div>
                {errors.email && (
                  <p id="login-email-error" role="alert" className="mt-2 text-sm text-[var(--color-brand-error)]">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium mb-2 text-[var(--color-text-primary)]">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-text-secondary)]" aria-hidden="true" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => handlePasswordChange(e.target.value)}
                    className="w-full pl-12 pr-12 py-3 bg-[var(--color-surface-dark)] border border-[var(--color-border-default)] rounded-xl text-[var(--color-text-primary)] placeholder:text-[color-mix(in-srgb,var(--color-text-primary),40%_transparent)] focus:border-[var(--color-brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)] transition-colors"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={passwordErrorId}
                    aria-required="true"
                    placeholder={t('auth.enterPassword')}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)] rounded"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && (
                  <p id="login-password-error" role="alert" className="mt-2 text-sm text-[var(--color-brand-error)]">
                    {errors.password}
                  </p>
                )}
              </div>
            </fieldset>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded bg-[var(--color-surface-dark)] border border-[var(--color-border-default)] checked:bg-[var(--color-brand-primary)] checked:border-[var(--color-brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)] transition-colors"
                  aria-describedby="remember-description"
                />
                <span id="remember-description" className="text-sm text-[var(--color-text-secondary)]">
                  {t('auth.rememberMe')}
                </span>
              </label>
              <button
                type="button"
                onClick={onNavigateToForgotPassword}
                className="text-sm text-[var(--color-brand-primary)] hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)]"
                aria-label={t('auth.forgotPassword')}
              >
                {t('auth.forgotPassword')}
              </button>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-[var(--color-brand-primary)] text-[var(--color-text-primary)] rounded-xl font-bold hover:brightness-110 hover:shadow-[0_12px_30px_rgba(var(--color-brand-primary-rgb),0.25)] transition-all disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)]"
              aria-busy={isLoading}
              aria-disabled={isLoading}
            >
              {isLoading ? t('auth.loggingIn') : t('auth.logIn')}
            </button>
          </form>

          <footer className="mt-6 pt-6 border-t border-[color-mix(in-srgb,var(--color-text-primary),10%_transparent)] text-center">
            <p className="text-sm text-[var(--color-text-secondary)]">
              {t('auth.noAccount')}{' '}
              <button
                onClick={onNavigateToSignup}
                className="text-[var(--color-brand-primary)] hover:brightness-110 font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-background)]"
                type="button"
                aria-label={t('auth.switchToSignup')}
              >
                {t('auth.signUp')}
              </button>
            </p>
          </footer>
        </section>
      </main>
    </div>
  );
};
