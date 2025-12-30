import { useState, useEffect, useMemo, useCallback } from 'react';
import { Sparkles, ChevronRight, Loader2, User, Star, Crown, ArrowLeft } from 'lucide-react';
import { useTranslation } from '../../../hooks/useTranslation';
import { useSubscription } from '../../../hooks/useSubscription';
import { useAuth } from '../../../hooks/useAuth';
import { FeaturesComparisonSection } from '../landing/sections/FeaturesComparisonSection';
import styles from './Pricing.module.css';

interface SubscriptionPlan {
  id: string;
  name: string;
  price_monthly: number | null;
  credits_monthly: number;
  features: {
    aiVideos?: number;
    exportMinutes?: number;
    voiceMinutes?: number;
    aiImages?: number;
  } | null;
}

interface PricingProps {
  onBack?: () => void;
}

const getPlanIcon = (name: string): 'user' | 'star' | 'crown' => {
  const lower = name.toLowerCase();
  if (lower.includes('pro')) return 'star';
  if (lower.includes('premium') || lower.includes('enterprise')) return 'crown';
  return 'user';
};

const getPlanId = (name: string): 'beginner' | 'pro' | 'premium' => {
  const lower = name.toLowerCase();
  if (lower.includes('pro')) return 'pro';
  if (lower.includes('premium') || lower.includes('enterprise')) return 'premium';
  return 'beginner';
};

export const Pricing = ({ onBack }: PricingProps) => {
  const { t } = useTranslation();
  const { user, session, loading: authLoading } = useAuth();
  const { plan: currentPlan, loading: subscriptionLoading } = useSubscription();
  const [isAnnual, setIsAnnual] = useState(false); // Only monthly plans available for now
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const searchParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const isPaywallReason = searchParams.get('reason') === 'paywall';

  // Monitor auth state changes for debugging and auto-clear wait messages
  useEffect(() => {
    console.log('🔍 Auth state changed in Pricing component:', {
      hasUser: !!user,
      hasSession: !!session,
      hasAccessToken: !!session?.access_token,
      authLoading,
      userId: user?.id,
      sessionExpiresAt: session?.expires_at ? new Date(session.expires_at * 1000).toISOString() : 'N/A',
      timestamp: new Date().toISOString()
    });
    
    // Auto-clear "waiting" error message when session becomes available
    if (errorMessage && errorMessage.includes('wait') && !authLoading) {
      // Check both hook state and direct session
      const hasSessionFromHook = !!session?.access_token;
      
      // Session check removed - backend unavailable
    }
  }, [user, session, authLoading, errorMessage]);

  useEffect(() => {
    // Pricing plans are no longer available - backend has been removed
    setLoading(false);
    setPlans([]);
    setErrorMessage('Pricing plans are not available. Backend has been removed.');
  }, []);

  const handleSubscribe = async (planId: string) => {
    console.log('🔘 handleSubscribe called with planId:', planId);
    
    // Check login information without refreshing the page
    console.log('🔍 Checking saved login information...');
    
    // Wait a moment for any pending auth state updates
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Subscriptions are not available - backend has been removed
    setErrorMessage('Subscriptions are not available. Backend has been removed.');
  };

  const proceedWithSubscription = useCallback(async (_planId: string) => {
    // Subscriptions are not available - backend has been removed
    setErrorMessage('Subscriptions are not available. Backend has been removed.');
    setProcessingPlanId(null);
  }, []);


  const sortedPlans = useMemo(() => 
    [...plans].sort((a, b) => (a.price_monthly ?? 0) - (b.price_monthly ?? 0)),
    [plans]
  );
  
  const popularPlanIndex = Math.floor(sortedPlans.length / 2);
  const currentPlanId = currentPlan?.id;

  if (loading || subscriptionLoading) {
    return (
      <div className={styles.pricingContainer}>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="animate-spin" size={32} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.pricingContainer}>
      {onBack && (
        <button 
          onClick={onBack}
          className={styles.backButton}
          type="button"
          aria-label={t('common.back')}
        >
          <ArrowLeft size={20} />
          <span>{t('common.back')}</span>
        </button>
      )}

      {isPaywallReason && (
        <div className={styles.paywallAlert}>
          <Crown className={styles.paywallIcon} size={24} />
          <div className={styles.paywallText}>
            <h2>{t('pricing.subscriptionRequired.title')}</h2>
            <p>{t('pricing.subscriptionRequired.description')}</p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className={styles.paywallAlert} role="alert" aria-live="polite">
          <div className={styles.paywallText}>
            <h2>{t('common.error')}</h2>
            <p>{errorMessage}</p>
          </div>
        </div>
      )}
      
      <div className={styles.header}>
        <h1 className={styles.title}>{t('pricing.title')}</h1>
        <p className={styles.subtitle}>{t('pricing.subtitle')}</p>
      </div>

      {/* Show annual toggle if annual plans are configured */}
      {plans.some(plan => plan.price_monthly && plan.price_monthly > 0) && (
        <div className={styles.toggleWrapper}>
          <div className={styles.toggleContainer}>
            <button 
              onClick={() => setIsAnnual(false)} 
              className={`${styles.toggleButton} ${!isAnnual ? styles.toggleButtonActive : ''}`}
              type="button"
              aria-pressed={!isAnnual}
            >
              {t('pricing.monthly')}
            </button>
            <button 
              onClick={() => setIsAnnual(true)} 
              className={`${styles.toggleButton} ${isAnnual ? styles.toggleButtonActive : ''}`}
              type="button"
              aria-pressed={isAnnual}
            >
              {t('pricing.annual')}
              <span className={styles.discountBadge}>{t('pricing.save')}</span>
            </button>
          </div>
        </div>
      )}

      <div className={styles.plansGrid}>
        {sortedPlans.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyStateText}>{t('pricing.noPlansAvailable') || 'Pricing plans are currently unavailable. Please try again later.'}</p>
          </div>
        ) : (
          sortedPlans.map((plan, index) => {
            const planId = getPlanId(plan.name);
            const icon = getPlanIcon(plan.name);
            const isPopular = index === popularPlanIndex;
            const isCurrent = plan.id === currentPlanId;
            // Convert from cents to dollars
            const monthlyPriceInCents = plan.price_monthly ?? 0;
            const monthlyPrice = monthlyPriceInCents / 100;
            const monthlyEquivalent = monthlyPrice * 0.5;
            const yearlyTotal = monthlyPrice * 12 * 0.5;
            const displayPrice = isAnnual ? monthlyEquivalent : monthlyPrice;
            const features = plan.features || {};
            const isProcessing = processingPlanId === plan.id;

            return (
              <div key={plan.id} className={styles.planCard}>
                {isPopular && (
                  <div className={styles.popularBadge}>
                    <Sparkles size={14} />
                    {t('landing.pricing.mostPopular')}
                  </div>
                )}
                <div className={`${styles.planCardBackground} ${isPopular ? styles.planCardBackgroundPopular : ''}`}>
                  <div className={`${styles.planCardGlow} ${styles.planCardGlowTop} ${isPopular ? styles.planCardGlowPopular : ''}`} />
                  <div className={`${styles.planCardGlow} ${styles.planCardGlowBottom} ${isPopular ? styles.planCardGlowPopular : ''}`} />
                </div>

                <div className={styles.planCardContent}>
                  <div className={`${styles.planIcon} ${isPopular ? styles.planIconPopular : styles.planIconDefault}`}>
                    {icon === 'user' && <User size={20} style={{ color: 'var(--color-brand-primary)' }} />}
                    {icon === 'star' && <Star size={20} style={{ color: 'var(--color-brand-primary)' }} />}
                    {icon === 'crown' && <Crown size={20} style={{ color: 'var(--color-brand-primary)' }} />}
                  </div>

                  <h3 className={styles.planName}>
                    {t(`landing.pricing.names.${planId}`)}
                    {isAnnual && monthlyPrice !== 0 && (
                      <span className={styles.cardDiscountBadge}>{t('pricing.save')}</span>
                    )}
                  </h3>

                  <div className={styles.priceContainer}>
                    <div className={styles.priceRow}>
                      <span className={styles.priceAmount}>CA${displayPrice.toFixed(2)}</span>
                      <span className={styles.pricePeriod}>/{t('landing.pricing.period.month')}</span>
                    </div>
                    {isAnnual && monthlyPrice !== 0 && (
                      <div className={styles.billedAnnually}>
                        {t('pricing.billedAnnually', { amount: `CA$${yearlyTotal.toFixed(2)}` })}
                      </div>
                    )}
                  </div>

                  <p className={styles.planDescription}>
                    {t(`pricing.plans.${planId}.description`)}
                  </p>

                  <ul className={styles.featuresList}>
                    {[
                      { key: 'aiVideos', count: features.aiVideos },
                      { key: 'exportMinutes', count: features.exportMinutes },
                      { key: 'voiceMinutes', count: features.voiceMinutes },
                      { key: 'aiImages', count: features.aiImages },
                    ].filter(f => f.count !== undefined).map((feature) => (
                      <li key={feature.key} className={styles.featureItem}>
                        <div className={`${styles.featureIcon} ${isPopular ? styles.featureIconPopular : styles.featureIconDefault}`}>
                          <div className={`${styles.featureDot} ${isPopular ? styles.featureDotPopular : styles.featureDotDefault}`} />
                        </div>
                        <span className={styles.featureText}>{t(`landing.pricing.features.${feature.key}`, { count: feature.count })}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    className={`${styles.planButton} ${isCurrent ? styles.planButtonCurrent : ''}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      console.log('🔘 Button clicked for plan:', plan.id, plan.name);
                      handleSubscribe(plan.id);
                    }}
                    disabled={isProcessing || isCurrent}
                  >
                    {isProcessing ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <>
                        <span className={styles.buttonText}>
                          {isCurrent ? t('pricing.viewCurrent') : t('pricing.getStarted')}
                        </span>
                        {!isCurrent && <ChevronRight className={styles.buttonIcon} />}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <FeaturesComparisonSection />
    </div>
  );
};
