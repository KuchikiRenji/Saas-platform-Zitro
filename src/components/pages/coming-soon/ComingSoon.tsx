import React from 'react';
import { Home, Sparkles } from 'lucide-react';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePaywall } from '../../../hooks/usePaywall';

interface ComingSoonProps {
  onBack?: () => void;
}

export const ComingSoon: React.FC<ComingSoonProps> = ({ onBack }) => {
  const { t } = useTranslation();
  const { navigateToHome } = usePaywall();

  const handleBackToHome = () => {
    if (onBack) onBack();
    else navigateToHome();
  };

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center mb-6">
        <Sparkles size={32} className="text-amber-400" strokeWidth={1.5} />
      </div>
      <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">
        {t('comingSoon.title') || 'Coming Soon'}
      </h1>
      <p className="text-zinc-400 max-w-md mb-8">
        {t('comingSoon.description') || 'This feature is not available yet. We\'re working on it!'}
      </p>
      <button
        type="button"
        onClick={handleBackToHome}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium transition-colors border border-white/10"
      >
        <Home size={18} strokeWidth={2} />
        {t('comingSoon.backToHome') || 'Back to Home'}
      </button>
    </div>
  );
};
