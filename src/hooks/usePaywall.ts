import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';
import { useCallback } from 'react';
import { usePaywallContext } from '../contexts/PaywallContext';
import type { ViewType } from '../types';
import { isFeatureView as isFeature, isAllowedFeatureView as isAllowed } from '../constants/access';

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

  const navigateToComingSoon = useCallback(() => {
    window.dispatchEvent(new CustomEvent('app:navigate', {
      detail: { view: 'coming-soon', search: '' },
    }));
  }, []);

  const navigateToHome = useCallback(() => {
    window.dispatchEvent(new CustomEvent('app:navigate', {
      detail: { view: 'home', search: '' },
    }));
  }, []);

  /**
   * Single gate for feature access. Call before navigating to a feature or executing a feature action.
   * 1) Unauthenticated → show login/register modal, block.
   * 2) Authenticated but not subscribed → redirect to payment page.
   * 3) Authenticated + subscribed but feature not in allowed list → redirect to Coming Soon.
   * 4) Otherwise allow.
   */
  const requireFeatureAccess = useCallback((view: ViewType, featureLabel?: string): boolean => {
    if (loading) return false;

    if (!user) {
      showPaywall(featureLabel ?? view);
      return false;
    }

    if (!isActive && !profile?.is_admin) {
      navigateToPricing();
      return false;
    }

    if (isFeature(view) && !isAllowed(view)) {
      navigateToComingSoon();
      return false;
    }

    return true;
  }, [user, loading, isActive, showPaywall, navigateToPricing, navigateToComingSoon, profile?.is_admin]);

  /** Use for actions that should send unauthenticated users to login and non-subscribed to pricing (e.g. video download). */
  const requireLoginOrSubscription = useCallback((featureName?: string): boolean => {
    if (loading) return false;
    if (!user) {
      navigateToLogin();
      return false;
    }
    if (!isActive && !profile?.is_admin) {
      navigateToPricing();
      return false;
    }
    return true;
  }, [user, loading, isActive, navigateToLogin, navigateToPricing, profile?.is_admin]);

  const requireSubscription = useCallback((featureName?: string): boolean => {
    if (loading) return false;
    if (!user) {
      navigateToPricing();
      return false;
    }
    if (!isActive && !profile?.is_admin) {
      navigateToPricing();
      return false;
    }
    return true;
  }, [user, loading, isActive, navigateToPricing, profile?.is_admin]);

  return {
    isBlocked: !user || (!isActive && !profile?.is_admin),
    requireSubscription,
    requireFeatureAccess,
    requireLoginOrSubscription,
    navigateToPricing,
    navigateToLogin,
    navigateToComingSoon,
    navigateToHome,
    showPaywall,
  };
}

