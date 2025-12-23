import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';
import { useCallback } from 'react';
import { usePaywallContext } from '../contexts/PaywallContext';

export function usePaywall() {
  const { user, profile } = useAuth();
  const { isActive } = useSubscription();
  const { showPaywall } = usePaywallContext();

  const navigateToPricing = useCallback(() => {
    window.dispatchEvent(new CustomEvent('app:navigate', { 
      detail: { view: 'pricing', search: '?reason=paywall' } 
    }));
  }, []);

  const requireSubscription = useCallback((featureName?: string): boolean => {
    // Step 1: First check if user is authenticated (has valid session/token)
    if (!user) {
      // User is not logged in - navigate to login page
      window.dispatchEvent(new CustomEvent('app:navigate', { 
        detail: { view: 'login', search: '?reason=paywall' } 
      }));
      return false;
    }

    // Step 2: User is authenticated - check subscription status
    if (!isActive && !profile?.is_admin) {
      // User is logged in but doesn't have active subscription - show paywall/pricing
      showPaywall(featureName);
      return false;
    }

    // Step 3: User is authenticated and has active subscription - allow access
    return true;
  }, [user, isActive, showPaywall, profile?.is_admin]);

  return {
    isBlocked: !user || (!isActive && !profile?.is_admin),
    requireSubscription,
    navigateToPricing,
    showPaywall,
  };
}

