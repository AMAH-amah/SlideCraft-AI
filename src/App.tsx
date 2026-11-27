import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect } from 'react';
import Dashboard from './pages/Dashboard';
import ClientChat from './pages/ClientChat';
import Settings from './pages/Settings';
import Generation from './pages/Generation';
import BriefReview from './pages/BriefReview';
import PlanReview from './pages/PlanReview';
import LoginPage from './pages/LoginPage';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import { useAppStore } from './store/useAppStore';
import { useAuthStore } from './store/useAuthStore';
import { ToastProvider } from './components/Toast';
import { ThemeProvider } from './components/ThemeProvider';
import { getMe } from './services/authApi';
// Lazy-load heavy components
const Preview = lazy(() => import('./pages/Preview'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-full bg-base">
      <div className="flex flex-col items-center gap-4">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-muted font-medium">Loading...</p>
      </div>
    </div>
  );
}

function AppInner() {
  const location = useLocation();
  const currentStep = useAppStore((state) => state.currentStep);
  const loadAllProjects = useAppStore((state) => state.loadAllProjects);
  const { isAuthenticated, logout, setAuth } = useAuthStore();

  const showSidebar = (currentStep === 'generate' || currentStep === 'preview')
    && location.pathname !== '/'
    && location.pathname !== '/settings';

  useEffect(() => {
    const initSession = async () => {
      if (isAuthenticated) {
        try {
          const user = await getMe();
          const token = useAuthStore.getState().token;
          if (token) useAuthStore.getState().setAuth(user, token);
          
          await useAppStore.getState().loadAllProjects();
        } catch (e) {
          // Token invalid or expired
          useAuthStore.getState().logout();
        }
      }
    };
    initSession();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <div className="flex h-screen bg-base text-primary overflow-hidden">
      {showSidebar && <Sidebar />}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar />

        <main className="flex-1 relative overflow-hidden">
          <AnimatePresence mode="wait">
            <Suspense fallback={<PageLoader />}>
              <Routes location={location} key={location.pathname}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/chat" element={<ClientChat />} />
                <Route path="/brief-review" element={<BriefReview />} />
                <Route path="/plan-review" element={<PlanReview />} />
                <Route path="/generate" element={<Generation />} />
                <Route path="/preview" element={<Preview />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </Suspense>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <Router>
      <ThemeProvider>
        <ToastProvider>
          <AppInner />
        </ToastProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
