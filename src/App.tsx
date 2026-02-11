import { useState, useCallback, Suspense, lazy, useEffect } from 'react';
import { AnalyticsListener } from './lib/analytics';
import { useTranslation } from './hooks/useTranslation';
import { useAuth } from './contexts/AuthContext';
import { PaywallProvider, usePaywallContext } from './contexts/PaywallContext';
import {
  Sidebar,
  MainGrid,
  Library,
  Profile,
  Pricing,
  LandingPageViblo,
  ServicePage,
  Login,
  Signup,
  ForgotPassword,
  ResetPassword,
  ComingSoon,
  ErrorBoundary,
  MobileBottomNav,
  PaywallModal
} from './components';
import { usePaywall } from './hooks/usePaywall';
import { useSubscription } from './hooks/useSubscription';
import { FEATURE_VIEWS, isAllowedFeatureView } from './constants/access';
import { AuthCallback } from './components/pages/auth/AuthCallback';
import { PageContainer } from './components/common/layout';
import { DESIGN_TOKENS, CREATE_OPTIONS, CSS_CUSTOM_PROPERTIES } from './constants';
import { BottomSheet } from './components/shared/BottomSheet';
import { buildUrl, resolveViewFromLocation, resolveCreationMode, type ViewType, type CreationMode } from './constants/routes';

// Views that are publicly accessible (no auth required to view).
// Users can see all features when they click "Start Creating for Free"; paywall/pricing applies when they use a feature.
const PUBLIC_VIEWS: ViewType[] = [
  'landing',
  'login',
  'signup',
  'forgot-password',
  'reset-password',
  'auth-callback',
  'pricing',
  'services',
  'home',
  'library',
  'profile',
  'coming-soon',
  'edit-video',
  'create-story',
  'create-image',
  'video-ranking',
  'text-story',
  'story-video',
  'split-screen',
  'auto-clipping',
  'voice-clone',
  'video-transcriber',
  'video-downloader',
  'download-instagram',
  'download-tiktok',
  'download-youtube',
  'quick-subtitles',
  'reddit-video',
  'background-remover',
  'vocal-remover',
  'mp3-converter',
  'video-compressor',
  'audio-balancer',
  'speech-enhancer',
  'veo3-video',
];

interface CreateBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: ViewType, mode?: CreationMode) => void;
}

const CreateBottomSheet = ({ isOpen, onClose, onNavigate }: CreateBottomSheetProps) => {
  const { t } = useTranslation();
  
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} snapPoints={[0.7, 0.9]}>
      <div className="px-4 pb-6">
        <h2 className="text-lg font-bold text-white mb-4 text-center">{t('home.title')}</h2>
        <div className="grid grid-cols-3 gap-3">
          {CREATE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.view}
                onClick={() => onNavigate(option.view, option.mode)}
                className="flex flex-col items-center justify-center p-4 rounded-2xl bg-zinc-900/80 border border-white/5 hover:border-white/20 active:scale-95 transition-all touch-target-lg"
                type="button"
              >
                <div className={`w-12 h-12 rounded-xl bg-zinc-800 flex items-center justify-center mb-2 ${option.color}`}>
                  <Icon size={24} strokeWidth={1.8} />
                </div>
                <span className="text-[10px] sm:text-xs text-white/80 text-center leading-tight line-clamp-2">
                  {t(option.labelKey)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
};

const ProtectedViewWrapper: React.FC<{ children: React.ReactNode; currentView: ViewType }> = ({ children, currentView }) => {
  const { user, profile, loading: authLoading, session } = useAuth();
  const { showPaywall } = usePaywallContext();
  const { isActive, loading: subscriptionLoading } = useSubscription();
  const { t } = useTranslation();

  const isPublic = PUBLIC_VIEWS.includes(currentView);
  const isFeatureView = FEATURE_VIEWS.includes(currentView);
  const requiresAuth = currentView === 'clash';

  // Feature view access: unauthenticated → modal; unsubscribed → pricing; not allowed → coming soon
  useEffect(() => {
    if (!isFeatureView || authLoading || subscriptionLoading) return;
    if (!user) {
      showPaywall(currentView);
      return;
    }
    if (!isActive && !profile?.is_admin) {
      window.dispatchEvent(new CustomEvent('app:navigate', {
        detail: { view: 'pricing', search: '?reason=paywall' },
      }));
      return;
    }
    if (!isAllowedFeatureView(currentView)) {
      window.dispatchEvent(new CustomEvent('app:navigate', {
        detail: { view: 'coming-soon', search: '' },
      }));
    }
  }, [isFeatureView, currentView, user, authLoading, subscriptionLoading, isActive, profile?.is_admin, showPaywall]);

  useEffect(() => {
    if (requiresAuth && !authLoading) {
      const hasValidSession = !!session?.access_token && !!user;
      if (hasValidSession && !profile?.is_admin) {
        showPaywall(t(`nav.${currentView.replace('-', '')}`) || currentView, true);
      } else if (!hasValidSession) {
        showPaywall(t(`nav.${currentView.replace('-', '')}`) || currentView, true);
      }
    } else if (isPublic) {
      window.dispatchEvent(new CustomEvent('app:hide-paywall-forced'));
    }
  }, [requiresAuth, isPublic, authLoading, user, session, profile, currentView, showPaywall, t]);

  // Only show loading for views that require auth AND we're still checking session
  // Once we have a session (or confirmed no session), render immediately
  // Don't wait for profile or subscription
  if (requiresAuth && authLoading) {
    // Only block if we're still loading auth state
    // Once session is confirmed (or not), render immediately
    return <LoadingFallback />;
  }

  // Only block admin dashboard if we have a session but user is not admin
  // If no session, let it render (paywall will show)
  if (requiresAuth && session?.access_token && user && !profile?.is_admin) {
    return null;
  }

  // All other views are accessible (auth checked at feature level)
  return <>{children}</>;
};
const EditVideo = lazy(() => import('./components/features/editor/EditVideo').then(m => ({ default: m.EditVideo })));
const CreateStory = lazy(() => import('./components/features/story').then(m => ({ default: m.CreateStory })));
const CreateImage = lazy(() => import('./components/features/image').then(m => ({ default: m.CreateImage })));
const VideoRanking = lazy(() => import('./components/features/ranking').then(m => ({ default: m.VideoRanking })));
const TextStory = lazy(() => import('./components/features/story').then(m => ({ default: m.TextStory })));
const StoryVideo = lazy(() => import('./components/features/story').then(m => ({ default: m.StoryVideo })));
const SplitScreen = lazy(() => import('./components/features/splitscreen').then(m => ({ default: m.SplitScreen })));
const AutoClipping = lazy(() => import('./components/features/autoclipping').then(m => ({ default: m.AutoClipping })));
const VoiceClone = lazy(() => import('./components/features/voiceclone').then(m => ({ default: m.VoiceClone })));
const VideoTranscriber = lazy(() => import('./components/features/transcriber').then(m => ({ default: m.VideoTranscriber })));
const VideoDownloader = lazy(() => import('./components/features/downloader').then(m => ({ default: m.VideoDownloader })));
const QuickSubtitles = lazy(() => import('./components/features/quicksubtitles').then(m => ({ default: m.QuickSubtitles })));
const RedditVideo = lazy(() => import('./components/features/redditvideo').then(m => ({ default: m.RedditVideo })));
const BackgroundRemover = lazy(() => import('./components/features/backgroundremover').then(m => ({ default: m.BackgroundRemover })));
const VocalRemover = lazy(() => import('./components/features/vocalremover').then(m => ({ default: m.VocalRemover })));
const Mp3Converter = lazy(() => import('./components/features/mp3converter').then(m => ({ default: m.Mp3Converter })));
const VideoCompressor = lazy(() => import('./components/features/videocompressor').then(m => ({ default: m.VideoCompressor })));
const AudioBalancer = lazy(() => import('./components/features/audiobalancer').then(m => ({ default: m.AudioBalancer })));
const SpeechEnhancer = lazy(() => import('./components/features/speechenhancer').then(m => ({ default: m.SpeechEnhancer })));
const Veo3StyleVideo = lazy(() => import('./components/features/veo3').then(m => ({ default: m.Veo3StyleVideo })));
const AdminDashboard = lazy(() => import('./components/pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));

type SimpleViewComponent = React.LazyExoticComponent<React.ComponentType<{ onBack: () => void }>>;

const SIMPLE_VIEW_COMPONENTS: Partial<Record<ViewType, SimpleViewComponent>> = {
  'video-ranking': VideoRanking,
  'split-screen': SplitScreen,
  'auto-clipping': AutoClipping,
  'voice-clone': VoiceClone,
  'video-transcriber': VideoTranscriber,
  'quick-subtitles': QuickSubtitles,
  'reddit-video': RedditVideo,
  'background-remover': BackgroundRemover,
  'vocal-remover': VocalRemover,
  'mp3-converter': Mp3Converter,
  'video-compressor': VideoCompressor,
  'audio-balancer': AudioBalancer,
  'speech-enhancer': SpeechEnhancer,
  'veo3-video': Veo3StyleVideo,
};

const ERROR_BOUNDARY_VIEWS: Partial<Record<ViewType, SimpleViewComponent>> = {
  'text-story': TextStory,
  'story-video': StoryVideo,
};

const DOWNLOAD_PLATFORM_MAP: Partial<Record<ViewType, 'instagram' | 'tiktok' | 'youtube'>> = {
  'video-downloader': 'instagram',
  'download-instagram': 'instagram',
  'download-tiktok': 'tiktok',
  'download-youtube': 'youtube',
};

const LoadingFallback = () => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-center min-h-[400px] h-full">
      <div className="text-center animate-fade-in">
        <div className="relative w-12 h-12 mx-auto mb-4">
          <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-transparent border-t-blue-500 rounded-full animate-spin"></div>
        </div>
        <p className="text-zinc-400 text-sm font-medium">{t('common.loading')}</p>
      </div>
    </div>
  );
};
const isBrowser = typeof window !== 'undefined';

interface LayoutWithSidebarProps {
  currentView: ViewType;
  onNavigate: (view: ViewType) => void;
  children: React.ReactNode;
  onCreateClick?: () => void;
}

const LayoutWithSidebar = ({ currentView, onNavigate, children, onCreateClick }: LayoutWithSidebarProps) => (
  <div 
    className="h-dvh h-screen bg-background text-white font-sans flex flex-col lg:flex-row overflow-hidden selection:bg-blue-500/30" 
    style={{ ['--sidebar-offset' as string]: DESIGN_TOKENS.layout.sidebar.offset } as React.CSSProperties}
  >
    <Sidebar currentView={currentView} onNavigate={onNavigate} />
    <div className="flex-1 flex flex-col overflow-y-auto overscroll-contain w-full h-full lg:pl-[116px] lg:pt-3 lg:pr-3 lg:pb-3 pb-20 lg:pb-3">
      {children}
    </div>
    <MobileBottomNav 
      currentView={currentView} 
      onNavigate={onNavigate} 
      onCreateClick={onCreateClick}
    />
  </div>
);
/** Gate: before navigating to a feature view, require auth + subscription + allowed feature. */
const AppRoot = () => {
  const { user } = useAuth();
  const { requireFeatureAccess, showPaywall } = usePaywall();
  const initialView = isBrowser ? resolveViewFromLocation(window.location.pathname) : 'landing';
  const initialMode = isBrowser ? resolveCreationMode(window.location.search, 'story') : 'story';
  const [currentView, setCurrentView] = useState<ViewType>(initialView);
  const [creationMode, setCreationMode] = useState<CreationMode>(initialMode);
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const syncWithLocation = useCallback(() => {
    if (!isBrowser) {
      return;
    }
    const nextView = resolveViewFromLocation(window.location.pathname);
    const nextMode = resolveCreationMode(window.location.search, creationMode);
    setCurrentView(nextView);
    setCreationMode(nextMode);
  }, [creationMode]);
  useEffect(() => {
    syncWithLocation();
    if (!isBrowser) {
      return;
    }
    
    // Don't validate session on mount - let useAuth's onAuthStateChange handle INITIAL_SESSION
    // This prevents race conditions and allows Supabase to properly restore the session
    
    const handlePopState = async () => {
      syncWithLocation();
      // Don't validate on navigation - session is already managed by useAuth
    };
    
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [syncWithLocation]); // Removed validateSession - not needed
  const handleNavigate = useCallback(
    async (view: ViewType, mode?: CreationMode, search?: string) => {
      const nextMode = mode ?? creationMode;
      const modeForUrl = view === 'create-story' ? nextMode : mode;
      if (isBrowser) {
        const targetUrl = buildUrl(view, modeForUrl);
        const finalUrl = search ? `${targetUrl}${search}` : targetUrl;
        window.history.pushState({ view, mode: nextMode }, '', finalUrl);
      }
      setCurrentView(view);
      setCreationMode(nextMode);
    },
    [creationMode]
  );

  /** For UI entry points: gate feature views (login modal / pricing / coming soon) before navigating. */
  const onNavigate = useCallback(
    (view: ViewType, mode?: CreationMode) => {
      if (!user && view === 'profile') {
        showPaywall('Profile');
        return;
      }
      if (!user && view === 'pricing') {
        showPaywall('Subscribe');
        return;
      }
      if (FEATURE_VIEWS.includes(view) && !requireFeatureAccess(view)) return;
      handleNavigate(view, mode);
    },
    [handleNavigate, requireFeatureAccess, user, showPaywall]
  );

  useEffect(() => {
    const handleAppNavigate = async (event: Event) => {
      const customEvent = event as CustomEvent<{ view: ViewType; mode?: CreationMode; search?: string }>;
      const { view, mode, search } = customEvent.detail;
      if (!user && view === 'profile') {
        showPaywall('Profile');
        return;
      }
      if (!user && view === 'pricing') {
        showPaywall('Subscribe');
        return;
      }
      await handleNavigate(view, mode, search);
    };

    window.addEventListener('app:navigate', handleAppNavigate as EventListener);
    return () => window.removeEventListener('app:navigate', handleAppNavigate as EventListener);
  }, [handleNavigate, user, showPaywall]);
  const handleBack = useCallback(() => {
    handleNavigate('home');
  }, [handleNavigate]);
  const handleAuthSuccess = useCallback(() => {
    console.log('🎯 handleAuthSuccess called');
    // After successful login, always go to home page
    // If user wants to subscribe, they can navigate to pricing from home
    // This prevents redirect loops and ensures clean navigation
    console.log('➡️ Navigating to home after successful login');
    handleNavigate('home');
  }, [handleNavigate]);
  const renderContent = () => {
    return (
      <ProtectedViewWrapper currentView={currentView}>
        {renderViewContent()}
      </ProtectedViewWrapper>
    );
  };

  const renderViewContent = () => {
    if (currentView === 'landing') {
      return <LandingPageViblo onNavigate={(view) => onNavigate(view)} />;
    }
    if (currentView === 'clash') {
      return (
        <Suspense fallback={<LoadingFallback />}>
          <AdminDashboard />
        </Suspense>
      );
    }
    if (currentView === 'services') {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate} onCreateClick={() => setShowCreateSheet(true)}>
          <ServicePage onNavigate={(view) => onNavigate(view)} />
        </LayoutWithSidebar>
      );
    }
    if (currentView === 'login') {
      return (
        <Login
          key="login"
          onBack={() => handleNavigate('landing')}
          onSuccess={handleAuthSuccess}
          onNavigateToSignup={() => handleNavigate('signup')}
          onNavigateToForgotPassword={() => handleNavigate('forgot-password')}
        />
      );
    }
    if (currentView === 'signup') {
      return (
        <Signup
          key="signup"
          onBack={() => handleNavigate('landing')}
          onSuccess={handleAuthSuccess}
          onNavigateToLogin={() => handleNavigate('login')}
        />
      );
    }
    if (currentView === 'forgot-password') {
      return (
        <ForgotPassword
          onBack={() => handleNavigate('landing')}
          onNavigateToLogin={() => handleNavigate('login')}
        />
      );
    }
    if (currentView === 'reset-password') {
      return (
        <ResetPassword
          onBack={() => handleNavigate('landing')}
          onSuccess={handleAuthSuccess}
          onNavigateToLogin={() => handleNavigate('login')}
        />
      );
    }
    if (currentView === 'auth-callback') {
      return <AuthCallback />;
    }
    if (currentView === 'pricing' && !user) {
      return (
        <Suspense fallback={<LoadingFallback />}>
          <Pricing onBack={handleBack} />
        </Suspense>
      );
    }
    if (currentView === 'coming-soon') {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate} onCreateClick={() => setShowCreateSheet(true)}>
          <ComingSoon onBack={handleBack} />
        </LayoutWithSidebar>
      );
    }
    if (currentView === 'edit-video') {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate} onCreateClick={() => setShowCreateSheet(true)}>
          <Suspense fallback={<LoadingFallback />}>
            <EditVideo onBack={handleBack} />
          </Suspense>
        </LayoutWithSidebar>
      );
    }
    if (currentView === 'create-story') {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate}>
          <Suspense fallback={<LoadingFallback />}>
            <CreateStory mode={creationMode} onBack={handleBack} />
          </Suspense>
        </LayoutWithSidebar>
      );
    }
    if (currentView === 'create-image') {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate}>
          <Suspense fallback={<LoadingFallback />}>
            <CreateImage onBack={handleBack} />
          </Suspense>
        </LayoutWithSidebar>
      );
    }

    const ErrorBoundaryComponent = ERROR_BOUNDARY_VIEWS[currentView];
    if (ErrorBoundaryComponent) {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate}>
          <ErrorBoundary showDetails>
            <Suspense fallback={<LoadingFallback />}>
              <ErrorBoundaryComponent onBack={handleBack} />
            </Suspense>
          </ErrorBoundary>
        </LayoutWithSidebar>
      );
    }

    const downloadPlatform = DOWNLOAD_PLATFORM_MAP[currentView];
    if (downloadPlatform) {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate}>
          <Suspense fallback={<LoadingFallback />}>
            <VideoDownloader onBack={handleBack} platform={downloadPlatform} />
          </Suspense>
        </LayoutWithSidebar>
      );
    }

    const SimpleComponent = SIMPLE_VIEW_COMPONENTS[currentView];
    if (SimpleComponent) {
      return (
        <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate}>
          <Suspense fallback={<LoadingFallback />}>
            <SimpleComponent onBack={handleBack} />
          </Suspense>
        </LayoutWithSidebar>
      );
    }

    return (
      <LayoutWithSidebar currentView={currentView} onNavigate={onNavigate} onCreateClick={() => setShowCreateSheet(true)}>
        <PageContainer>
          {currentView === 'home' && <MainGrid onNavigate={onNavigate} />}
          {currentView === 'library' && <Library onNavigate={onNavigate} />}
          {currentView === 'profile' && <Profile onNavigate={onNavigate} />}
          {currentView === 'pricing' && (
            <Suspense fallback={<LoadingFallback />}>
              <Pricing onBack={handleBack} />
            </Suspense>
          )}
        </PageContainer>
        <CreateBottomSheet 
          isOpen={showCreateSheet} 
          onClose={() => setShowCreateSheet(false)} 
          onNavigate={(view, mode) => {
            setShowCreateSheet(false);
            onNavigate(view, mode);
          }}
        />
      </LayoutWithSidebar>
    );
  };

  return (
    <div style={CSS_CUSTOM_PROPERTIES as unknown as React.CSSProperties}>
      <AnalyticsListener />
      {renderContent()}
      <PaywallModal />
    </div>
  );
};

const App = () => (
  <PaywallProvider>
    <AppRoot />
  </PaywallProvider>
);
export default App;