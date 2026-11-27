import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Hammer, Settings as SettingsIcon, Plus, LayoutGrid, LogOut, Sun, Moon } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { motion, AnimatePresence } from 'framer-motion';
import StepIndicator from './StepIndicator';
import { useAuthStore } from '../store/useAuthStore';
import { useThemeStore } from '../store/useThemeStore';

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentProjectName = useAppStore((state) => state.currentProjectName);
  const currentStep = useAppStore((state) => state.currentStep);
  const createProject = useAppStore((state) => state.createProject);
  const { logout } = useAuthStore();
  const { theme, setTheme } = useThemeStore();

  const isHome = location.pathname === '/';
  const isSettings = location.pathname === '/settings';
  const isInProject = !isHome && !isSettings;

  const cycleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const handleNewPresentation = async () => {
    await createProject('Untitled Presentation');
    navigate('/chat');
  };

  return (
    <nav className="h-14 border-b border-white/5 bg-slate-950/90 backdrop-blur-xl px-4 md:px-5 flex items-center justify-between sticky top-0 z-50">
      {/* Left */}
      <div className="flex items-center gap-3 shrink-0">
        <Link to="/" className="flex items-center gap-2 group">
          <motion.div
            whileHover={{ rotate: -10 }}
            className="w-7 h-7 bg-gradient-to-br from-blue-500 to-blue-700 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/30"
          >
            <Hammer className="w-4 h-4 text-white" />
          </motion.div>
          <span className="font-bold text-[15px] tracking-tight hidden sm:block text-white">
            SlideCraft<span className="text-blue-400">AI</span>
          </span>
        </Link>

        {/* Breadcrumb */}
        {isInProject && (
          <div className="flex items-center gap-2 text-slate-500 pl-2 border-l border-slate-800 ml-1 hidden sm:flex">
            <Link to="/" className="text-slate-500 hover:text-slate-300 transition-colors text-xs">Dashboard</Link>
            <span className="text-slate-700">/</span>
            <span className="text-sm font-medium text-slate-300 max-w-[140px] truncate">{currentProjectName}</span>
          </div>
        )}
      </div>

      {/* Center — Step Indicator (only when in a project) */}
      {isInProject && (
        <div className="hidden md:flex items-center justify-center flex-1 min-w-0 px-4">
          <StepIndicator />
        </div>
      )}

      {/* Right */}
      <div className="flex items-center gap-1 shrink-0">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleNewPresentation}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </motion.button>

        <Link
          to="/"
          className={`p-2 rounded-lg transition-colors ${
            isHome ? 'bg-blue-500/10 text-blue-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
          title="Dashboard"
        >
          <LayoutGrid className="w-4 h-4" />
        </Link>

        <Link
          to="/settings"
          className={`p-2 rounded-lg transition-colors ${
            isSettings ? 'bg-blue-500/10 text-blue-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
          title="Settings"
        >
          <SettingsIcon className="w-4 h-4" />
        </Link>
        <button
          onClick={cycleTheme}
          className="p-2 rounded-lg transition-colors text-slate-400 hover:text-white hover:bg-slate-800 overflow-hidden relative w-8 h-8 flex items-center justify-center"
          title={`Theme: ${theme}`}
        >
          <AnimatePresence mode="wait">
            {theme === 'light' ? (
              <motion.div key="light" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ duration: 0.15 }} className="absolute">
                <Sun className="w-4 h-4" />
              </motion.div>
            ) : (
              <motion.div key="dark" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ duration: 0.15 }} className="absolute">
                <Moon className="w-4 h-4" />
              </motion.div>
            )}
          </AnimatePresence>
        </button>
        <button
          onClick={logout}
          className="p-2 rounded-lg transition-colors text-slate-400 hover:text-red-400 hover:bg-red-500/10"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
};

export default Navbar;