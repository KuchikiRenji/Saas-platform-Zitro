import { useState, useEffect, useMemo } from 'react';
import { Sparkles, User, Star, Crown, ChevronRight } from 'lucide-react';
import { useTranslation } from '../../../../hooks/useTranslation';
import { supabase, SUPABASE_CONFIGURED } from '../../../../lib/supabase';
import { ViewType } from '../../../../types';
import { FeaturesComparisonSection } from './FeaturesComparisonSection';
import styles from '../LandingPage.module.css';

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

interface PricingSectionProps {
  onNavigate: (view: ViewType) => void;
}

// Fallback plans to show immediately - no waiting for database
const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    id: 'beginner',
    name: 'Beginner',
    price_monthly: 2499,
    credits_monthly: 40,
    features: { aiVideos: 10, exportMinutes: 30, voiceMinutes: 30, aiImages: 100 }
  },
  {
    id: 'pro',
    name: 'Pro',
    price_monthly: 4999,
    credits_monthly: 120,
    features: { aiVideos: 30, exportMinutes: 120, voiceMinutes: 120, aiImages: 300 }
  },
  {
    id: 'premium',
    name: 'Premium',
    price_monthly: 8999,
    credits_monthly: 180,
    features: { aiVideos: 60, exportMinutes: 180, voiceMinutes: 180, aiImages: 500 }
  }
];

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

export const PricingSection = ({ onNavigate }: PricingSectionProps) => {
  const { t } = useTranslation();
  const [isAnnual, setIsAnnual] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(FALLBACK_PLANS);

  useEffect(() => {
    let isMounted = true;

    const fetchPlans = async () => {
      if (!SUPABASE_CONFIGURED) {
        console.log('Supabase not configured - using fallback plans');
        return;
      }

      try {
        const { data, error } = await supabase
          .from('subscription_plans')
          .select('*')
          .eq('is_active', true)
          .order('price_monthly', { ascending: true });

        if (!isMounted) return;

        if (error) {
          console.error('Error fetching plans:', error);
          return;
        }

        if (data && data.length > 0) {
          const parsedPlans: SubscriptionPlan[] = data.map(item => ({
            id: item.id,
            name: item.name,
            price_monthly: item.price_monthly !== null ? Number(item.price_monthly) : 0,
            credits_monthly: item.credits_monthly,
            features: typeof item.features === 'object' && item.features !== null ? item.features as SubscriptionPlan['features'] : null,
          }));
          setPlans(parsedPlans);
        }
      } catch (err) {
        console.error('Unexpected error fetching plans:', err);
      }
    };

    fetchPlans();

    return () => {
      isMounted = false;
    };
  }, []);

  const sortedPlans = useMemo(() => 
    [...plans].sort((a, b) => (a.price_monthly ?? 0) - (b.price_monthly ?? 0)),
    [plans]
  );
  const popularPlanIndex = sortedPlans.length > 0 ? Math.floor(sortedPlans.length / 2) : 0;

  return (
    <section id="pricing" className={styles.section}>
      <div className={styles.container}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionTitleWhite}>{t('landing.pricing.startWith')}</span>
          <br />
          <span className={styles.sectionTitleGradient}>{t('landing.pricing.today')}</span>
        </h2>
        <p className={styles.sectionSubtitle}>{t('landing.pricing.cancelAnytime')}</p>
        <div className={styles.toggleContainer}>
          <button 
            onClick={() => setIsAnnual(false)} 
            className={` ${!isAnnual ? styles.toggleButtonActive : styles.toggleButtonInactive}`}
            type="button"
            aria-pressed={!isAnnual}
            aria-label={t('landing.pricing.monthly')}
          >
            {t('landing.pricing.monthly')}
          </button>
          <button 
            onClick={() => setIsAnnual(true)} 
            className={` ${isAnnual ? styles.toggleButtonActive : styles.toggleButtonInactive}`}
            type="button"
            aria-pressed={isAnnual}
            aria-label={` - ${t('pricing.save')}`}
          >
            {t('landing.pricing.annual')}
            <span className={styles.discountBadge} aria-label={t('pricing.save')}>{t('pricing.save')}</span>
          </button>
        </div>
        <div className={styles.pricingGrid} role="list">
          {sortedPlans.map((plan, index) => {
            const planId = getPlanId(plan.name);
            const icon = getPlanIcon(plan.name);
            const isPopular = index === popularPlanIndex;
            const monthlyPriceInCents = plan.price_monthly ?? 0;
            const monthlyPrice = monthlyPriceInCents / 100;
            const monthlyEquivalent = monthlyPrice * 0.5;
            const yearlyTotal = monthlyPrice * 12 * 0.5;
            const displayPrice = isAnnual ? monthlyEquivalent : monthlyPrice;
            const features = plan.features || {};

            return (
              <article key={plan.id} className={` ${isPopular ? styles.pricingCardPopular : ''}`} role="listitem">
                {isPopular && (
                  <div className={styles.popularBadge} aria-label={t('landing.pricing.mostPopular')}>
                    <Sparkles size={14} aria-hidden="true" />
                    {t('landing.pricing.mostPopular')}
                  </div>
                )}
                <div className={` ${isPopular ? styles.pricingIconPopular : styles.pricingIconDefault}`} aria-hidden="true">
                  {icon === 'user' && <User size={24} className={styles.iconOrange} />}
                  {icon === 'star' && <Star size={24} className={styles.iconBlue} />}
                  {icon === 'crown' && <Crown size={24} className={styles.iconPink} />}
                </div>
                <h3 className={styles.pricingPlanName}>
                  {t(`landing.pricing.names.${planId}`)}
                  {isAnnual && plan.price_monthly !== 0 && (
                    <span className={styles.cardDiscountBadge}>{t('pricing.save')}</span>
                  )}
                </h3>
                <div className={styles.priceContainer}>
                  <div className={styles.pricingPrice}>
                    <span className={styles.priceAmount}>
                      CA$${displayPrice.toFixed(2)}
                    </span>
                    <span className={styles.pricePeriod}>
                      /{t('landing.pricing.period.month')}
                    </span>
                  </div>
                  {isAnnual && plan.price_monthly !== 0 && (
                    <div className={styles.billedAnnually}>
                      {t('pricing.billedAnnually', { amount: `CA$${yearlyTotal.toFixed(2)}` })}
                    </div>
                  )}
                </div>
                <p className={styles.planDescription}>{t(`pricing.plans.${planId}.description`)}</p>
                <ul className={styles.featuresList} role="list">
                  {[
                    { key: 'aiVideos', count: features.aiVideos },
                    { key: 'exportMinutes', count: features.exportMinutes },
                    { key: 'voiceMinutes', count: features.voiceMinutes },
                    { key: 'aiImages', count: features.aiImages },
                  ].filter(f => f.count !== undefined).map((feature) => (
                    <li key={feature.key} className={styles.featureItem} role="listitem">
                      <div className={` ${isPopular ? styles.featureIconPopular : styles.featureIconDefault}`} aria-hidden="true">
                        <div className={` ${isPopular ? styles.featureDotPopular : styles.featureDotDefault}`} />
                      </div>
                      <span className={styles.featureText}>{t(`landing.pricing.features.${feature.key}`, { count: feature.count })}</span>
                    </li>
                  ))}
                </ul>
                <button 
                  onClick={() => onNavigate('signup')} 
                  className={` ${isPopular ? styles.pricingButtonPopular : styles.pricingButtonDefault}`}
                  aria-label={` - ${t(`landing.pricing.names.${planId}`)}`}
                  type="button"
                >
                  {t('landing.pricing.getStarted')}
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
        <FeaturesComparisonSection />
      </div>
    </section>
  );
};
