import { Check } from 'lucide-react';
import { useTranslation } from '../../../../hooks/useTranslation';
import styles from '../LandingPage.module.css';

export const FeaturesComparisonSection = () => {
  const { t } = useTranslation();

  const workflowsFeatures = [
    { key: 'workflowCredits', beginner: 'beginner', pro: 'pro', premium: 'premium' },
    { key: 'fakeTextsVideo', beginner: true, pro: true, premium: true },
    { key: 'redditVideo', beginner: true, pro: true, premium: true },
    { key: 'splitScreenVideo', beginner: true, pro: true, premium: true },
    { key: 'streamerBlurVideo', beginner: true, pro: true, premium: true },
    { key: 'quickSubtitlesVideo', beginner: true, pro: true, premium: true },
  ];

  const toolsFeatures = [
    { key: 'aiVoiceovers', beginner: 'beginner', pro: 'pro', premium: 'premium' },
    { key: 'aiImages', beginner: 'beginner', pro: 'pro', premium: 'premium' },
    { key: 'veo3Credits', beginner: 'requiresTopup', pro: 'requiresTopup', premium: 'requiresTopup' },
    { key: 'vocalInstrumentalRemover', beginner: true, pro: true, premium: true },
    { key: 'aiBrainstorm', beginner: true, pro: true, premium: true },
    { key: 'youtubeDownloader', beginner: true, pro: true, premium: true },
    { key: 'tiktokDownloader', beginner: true, pro: true, premium: true },
  ];

  const renderFeatureValue = (feature: typeof workflowsFeatures[0] | typeof toolsFeatures[0], plan: 'beginner' | 'pro' | 'premium') => {
    const value = feature[plan];
    
    if (value === true) {
      // Show checkmark - solid green for Pro, outline for others
      const isPro = plan === 'pro';
      return (
        <div className={styles.featureCheckmark}>
          {isPro ? (
            <Check size={20} className={styles.featureCheckmarkSolid} />
          ) : (
            <div className={styles.featureCheckmarkOutline}>
              <Check size={16} />
            </div>
          )}
        </div>
      );
    }
    
    if (typeof value === 'string') {
      if (value === 'requiresTopup') {
        return <span className={styles.featureText}>{t('landing.features.requiresTopup')}</span>;
      }
      return <span className={styles.featureText}>{t(`landing.features.${feature.key}.${plan}`)}</span>;
    }
    
    return null;
  };

  return (
    <div className={styles.featuresComparisonContainer}>
      {/* Crayo Workflows Section */}
      <div className={styles.featuresTable}>
        <div className={styles.featuresTableHeader}>
          <div className={styles.featuresTableHeaderCell}>{t('landing.features.workflows.title')}</div>
          <div className={styles.featuresTableHeaderCell}>{t('landing.pricing.names.beginner')}</div>
          <div className={`${styles.featuresTableHeaderCell} ${styles.featuresTableHeaderCellPopular}`}>
            {t('landing.pricing.names.pro')}
          </div>
          <div className={styles.featuresTableHeaderCell}>{t('landing.pricing.names.premium')}</div>
        </div>
        <div className={styles.featuresTableBody}>
          {workflowsFeatures.map((feature, index) => (
            <div key={feature.key} className={styles.featuresTableRow}>
              <div className={styles.featuresTableRowLabel}>{t(`landing.features.${feature.key}`)}</div>
              <div className={styles.featuresTableRowCell}>{renderFeatureValue(feature, 'beginner')}</div>
              <div className={`${styles.featuresTableRowCell} ${styles.featuresTableRowCellPopular}`}>
                {renderFeatureValue(feature, 'pro')}
              </div>
              <div className={styles.featuresTableRowCell}>{renderFeatureValue(feature, 'premium')}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Crayo Tools Section */}
      <div className={styles.featuresTable}>
        <div className={styles.featuresTableHeader}>
          <div className={styles.featuresTableHeaderCell}>{t('landing.features.tools.title')}</div>
          <div className={styles.featuresTableHeaderCell}>{t('landing.pricing.names.beginner')}</div>
          <div className={`${styles.featuresTableHeaderCell} ${styles.featuresTableHeaderCellPopular}`}>
            {t('landing.pricing.names.pro')}
          </div>
          <div className={styles.featuresTableHeaderCell}>{t('landing.pricing.names.premium')}</div>
        </div>
        <div className={styles.featuresTableBody}>
          {toolsFeatures.map((feature, index) => (
            <div key={feature.key} className={styles.featuresTableRow}>
              <div className={styles.featuresTableRowLabel}>{t(`landing.features.${feature.key}`)}</div>
              <div className={styles.featuresTableRowCell}>{renderFeatureValue(feature, 'beginner')}</div>
              <div className={`${styles.featuresTableRowCell} ${styles.featuresTableRowCellPopular}`}>
                {renderFeatureValue(feature, 'pro')}
              </div>
              <div className={styles.featuresTableRowCell}>{renderFeatureValue(feature, 'premium')}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

