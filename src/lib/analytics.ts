import { useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';

export const useAnalytics = () => {
  const { user } = useAuth();

  const trackEvent = async (_eventName: string, _props: Record<string, any> = {}) => {
    // Analytics tracking disabled - backend has been removed
    // Events are no longer stored in database
  };

  return { trackEvent };
};

// Fallback UUID generator for non-secure contexts
const generateUUID = (): string => {
  // Try crypto.randomUUID first (available in secure contexts)
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  
  // Fallback: Generate UUID v4-like string
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

// Helper to get/set session ID
const getSessionId = () => {
  let sid = sessionStorage.getItem('zitro_sid');
  if (!sid) {
    sid = generateUUID();
    sessionStorage.setItem('zitro_sid', sid);
  }
  return sid;
};

// Component to track page views
export const AnalyticsListener = () => {
  const { trackEvent } = useAnalytics();

  useEffect(() => {
    // Track initial page view
    trackEvent('page_view');

    // Simple history listener for SPA navigation
    const originalPushState = history.pushState;
    history.pushState = function(...args) {
      originalPushState.apply(this, args);
      trackEvent('page_view');
    };

    window.addEventListener('popstate', () => trackEvent('page_view'));

    return () => {
      history.pushState = originalPushState;
      window.removeEventListener('popstate', () => trackEvent('page_view'));
    };
  }, []);

  return null;
};

