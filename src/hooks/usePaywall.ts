import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';
import { useCallback } from 'react';
import { usePaywallContext } from '../contexts/PaywallContext';

export function usePaywall() {
  const { user, profile, loading } = useAuth();
  const { isActive } = useSubscription();
  const { showPaywall } = usePaywallContext();

  const navigateToPricing = useCallback(() => {
    window.dispatchEvent(new CustomEvent('app:navigate', {
      detail: { view: 'pricing', search: '?reason=paywall' },
    }));
  }, []);

  const navigateToLogin = useCallback(() => {
    window.dispatchEvent(new CustomEvent('app:navigate', {
      detail: { view: 'login', search: '?reason=download' },
    }));
  }, []);

  /** Use for actions that should send unauthenticated users to login and non-subscribed to pricing (e.g. video download). */
  const requireLoginOrSubscription = useCallback((featureName?: string): boolean => {
    if (loading) {
      return false;
    }
    if (!user) {
      console.log('🔒 User not authenticated, redirecting to login...');
      navigateToLogin();
      return false;
    }
    if (!isActive && !profile?.is_admin) {
      console.log('💳 User needs subscription, redirecting to payment page...');
      navigateToPricing();
      return false;
    }
    return true;
  }, [user, loading, isActive, navigateToLogin, navigateToPricing, profile?.is_admin]);

  const requireSubscription = useCallback((featureName?: string): boolean => {
    // Step 1: Wait for auth to finish loading before making decisions
    if (loading) {
      console.log('⏳ Auth still loading, deferring subscription check...');
      return false;
    }

    // Step 2: Check if user is authenticated (has valid session/token)
    if (!user) {
      console.log('🔒 User not authenticated, redirecting to payment page...');
      // User is not logged in - direct to payment/pricing page (can sign up or log in there)
      navigateToPricing();
      return false;
    }

    // Step 3: User is authenticated - check subscription status
    if (!isActive && !profile?.is_admin) {
      console.log('💳 User needs subscription, redirecting to payment page...');
      // Direct non-subscribed users to the payment/pricing page
      navigateToPricing();
      return false;
    }

    // Step 4: User is authenticated and has active subscription - allow access
    console.log('✅ User authorized, allowing feature access');
    return true;
  }, [user, loading, isActive, navigateToPricing, profile?.is_admin]);

  return {
    isBlocked: !user || (!isActive && !profile?.is_admin),
    requireSubscription,
    requireLoginOrSubscription,
    navigateToPricing,
    navigateToLogin,
    showPaywall,
  };
}

