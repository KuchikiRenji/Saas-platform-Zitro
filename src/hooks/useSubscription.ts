import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';

type SubscriptionStatus = 'active' | 'canceled' | 'past_due' | 'trialing' | 'paused' | 'incomplete';

interface SubscriptionPlan {
  id: string;
  name: 'beginner' | 'pro' | 'premium';
  stripe_price_id: string | null;
  price_monthly: number;
  credits_monthly: number;
  storage_limit_gb: number;
  max_video_duration_minutes: number;
  max_export_quality: '720p' | '1080p' | '4k';
  features: {
    transcription: boolean;
    script_generation: boolean;
    text_to_speech: boolean;
    voice_clone: boolean;
    image_generation: boolean;
    video_export: boolean;
    watermark: boolean;
    priority_processing: boolean;
    api_access: boolean;
    max_projects: number;
    max_voice_profiles: number;
  };
}

interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  status: SubscriptionStatus;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  plan: SubscriptionPlan;
}

interface SubscriptionState {
  subscription: UserSubscription | null;
  plans: SubscriptionPlan[];
  loading: boolean;
  error: Error | null;
}

export function useSubscription() {
  const { profile } = useAuth();
  const [state, setState] = useState<SubscriptionState>({
    subscription: null,
    plans: [],
    loading: false,
    error: null,
  });

  const createCheckoutSession = useCallback(async (_planName: 'pro' | 'premium') => {
    return { error: new Error('Subscriptions unavailable. Backend has been removed.') };
  }, []);

  const createPortalSession = useCallback(async () => {
    return { error: new Error('Subscriptions unavailable. Backend has been removed.') };
  }, []);

  const cancelSubscription = useCallback(async () => {
    return { error: new Error('Subscriptions unavailable. Backend has been removed.') };
  }, []);

  const hasFeature = useCallback((_feature: keyof SubscriptionPlan['features']): boolean => {
    return false;
  }, []);

  const canExportQuality = useCallback((_quality: '720p' | '1080p' | '4k'): boolean => {
    return false;
  }, []);

  const getDaysUntilRenewal = useCallback((): number | null => {
    return null;
  }, []);

  return {
    ...state,
    plan: null,
    planName: 'beginner' as const,
    isActive: false,
    isPro: false,
    isEnterprise: false,
    hasFeature: (_feature: keyof SubscriptionPlan['features']): boolean => false,
    canExportQuality: (_quality: '720p' | '1080p' | '4k'): boolean => false,
    getDaysUntilRenewal,
    createCheckoutSession,
    createPortalSession,
    cancelSubscription,
    refresh: () => Promise.resolve(),
  };
}
