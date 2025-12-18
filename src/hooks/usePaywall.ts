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
    if (!isActive && !profile?.is_admin) {
      showPaywall(featureName);
      return false;
    }

    return true;
  }, [isActive, showPaywall, profile?.is_admin]);

  return {
    isBlocked: !user || (!isActive && !profile?.is_admin),
    requireSubscription,
    navigateToPricing,
    showPaywall,
  };
}

