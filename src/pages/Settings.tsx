import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import { Save, Bot, Brain, Code2, ShieldCheck, PenTool, CheckCircle2, XCircle, Loader2, Wifi, ToggleLeft, ToggleRight, Sun, Moon, ChevronDown } from 'lucide-react';
import { useThemeStore } from '../store/useThemeStore';
import { useToast } from '../components/Toast';
import axios from 'axios';

// ── نفس القائمة المسموح بها في السيرفر (server/index.js) — أي تعديل هنا يجب أن يُطابق هناك ──
const ALLOWED_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'nvidia/nemotron-3-nano-30b-a3b:free',
  'openai/gpt-oss-20b:free',
  'openrouter/free',
];

const Settings = () => {
  const { models, setModels, enableReviewFix, setEnableReviewFix } = useAppStore();
  const { theme, setTheme, resolved } = useThemeStore();
  const toast = useToast();
  const [healthStatus, setHealthStatus] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');

  const handleModelChange = (key: keyof typeof models, value: string) => {
    setModels({ [key]: value });
  };

  const checkHealth = async () => {
    setHealthStatus('checking');
    try {
      const resp = await axios.get('/api/health', { timeout: 5000 });
      if (resp.data.status === 'ok') {
        setHealthStatus('ok');
        toast.success('Server connected', 'API key is configured and server is running.');
      } else {
        setHealthStatus('error');
        toast.error('Server issue', 'Unexpected response from server.');
      }
    } catch (err) {
      setHealthStatus('error');
      toast.error('Connection failed', 'Make sure the server is running and Vite proxy is configured.');
    }
  };

  const modelFields = [
    { key: 'briefModel', label: 'Brief Extraction', icon: <PenTool className="w-4 h-4" />, desc: 'Summarizes chat into a structured brief.' },
    { key: 'planningModel', label: 'Strategy Planning', icon: <Brain className="w-4 h-4" />, desc: 'Creates the slide-by-slide presentation plan.' },
    { key: 'slideCodeModel', label: 'Slide Coding', icon: <Code2 className="w-4 h-4" />, desc: 'Generates React + Tailwind code for each slide.' },
    { key: 'reviewModel', label: 'Code Review', icon: <ShieldCheck className="w-4 h-4" />, desc: 'Checks slide quality and catches errors.' },
    { key: 'fixerModel', label: 'Code Fixer', icon: <Bot className="w-4 h-4" />, desc: 'Repairs code when review finds issues.' },
  ];

  return (
    <div className="h-full overflow-y-auto bg-slate-950 p-6 md:p-8">
      <div className="max-w-3xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold mb-1 text-white">Model Configuration</h1>
          <p className="text-slate-500 mb-8 text-sm">Choose the best models for each pipeline stage.</p>

          {/* Health Check */}
          <div className="mb-8 p-4 rounded-xl glass-card flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                healthStatus === 'ok' ? 'bg-emerald-500/15 text-emerald-400' :
                healthStatus === 'error' ? 'bg-red-500/15 text-red-400' :
                'bg-slate-800 text-slate-400'
              }`}>
                {healthStatus === 'checking' ? <Loader2 className="w-4 h-4 animate-spin" /> :
                 healthStatus === 'ok' ? <CheckCircle2 className="w-4 h-4" /> :
                 healthStatus === 'error' ? <XCircle className="w-4 h-4" /> :
                 <Wifi className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-sm font-medium text-white">Server Connection</p>
                <p className="text-[11px] text-slate-500">
                  {healthStatus === 'ok' ? 'Connected and ready' :
                   healthStatus === 'error' ? 'Connection failed' :
                   healthStatus === 'checking' ? 'Checking...' :
                   'Click to test connection'}
                </p>
              </div>
            </div>
            <button onClick={checkHealth} disabled={healthStatus === 'checking'}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition-colors disabled:opacity-50">
              Test Connection
            </button>
          </div>

          {/* Model Fields */}
          <div className="space-y-4">
            {modelFields.map((field) => (
              <div key={field.key} className="p-5 rounded-xl glass-card">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-600/10 flex items-center justify-center text-blue-400">{field.icon}</div>
                  <div>
                    <label className="text-sm font-semibold text-slate-200">{field.label}</label>
                    <p className="text-[11px] text-slate-500">{field.desc}</p>
                  </div>
                </div>
                <div className="relative">
                  <select
                    value={models[field.key as keyof typeof models]}
                    onChange={(e) => handleModelChange(field.key as keyof typeof models, e.target.value)}
                    className="w-full appearance-none bg-slate-950 border border-slate-800 rounded-lg pl-4 pr-10 py-2.5 text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all font-mono text-sm cursor-pointer"
                  >
                    {ALLOWED_MODELS.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            ))}
          </div>

          {/* Review & Fix Toggle */}
          <div className="mt-6 p-5 rounded-xl glass-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${enableReviewFix ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-200">Review & Fix Pipeline</label>
                  <p className="text-[11px] text-slate-500">
                    {enableReviewFix
                      ? 'Each slide is reviewed and auto-fixed after generation (uses more API credits)'
                      : 'Slides go directly to preview after generation (faster, cheaper)'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEnableReviewFix(!enableReviewFix)}
                className={`transition-colors ${enableReviewFix ? 'text-emerald-400' : 'text-slate-600'}`}
              >
                {enableReviewFix
                  ? <ToggleRight className="w-10 h-10" />
                  : <ToggleLeft className="w-10 h-10" />}
              </button>
            </div>
          </div>

          {/* Theme Preference */}
          <div className="mt-4 p-5 rounded-xl glass-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-slate-300">
                  {resolved === 'light' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-200">Theme Preference</label>
                  <p className="text-[11px] text-slate-500">
                    Choose your preferred interface theme.
                  </p>
                </div>
              </div>
              <div className="flex bg-slate-900 border border-slate-800 rounded-lg p-1">
                {(['light', 'dark'] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setTheme(t)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5
                      ${theme === t ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
                  >
                    {t === 'light' && <Sun className="w-3.5 h-3.5" />}
                    {t === 'dark' && <Moon className="w-3.5 h-3.5" />}
                    <span className="capitalize">{t}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
              <Save className="w-3.5 h-3.5" /> Settings saved automatically
            </div>
          </div>

          <div className="mt-10 p-5 rounded-xl bg-blue-500/5 border border-blue-500/10">
            <h3 className="text-blue-400 font-semibold mb-2 flex items-center gap-2 text-sm">
              <Bot className="w-4 h-4" /> Pro Tip
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              All available models here are free-tier via OpenRouter. Stronger reasoning models (like <span className="text-slate-200 font-mono">nvidia/nemotron-3-super-120b-a12b:free</span>) work best for <strong>Planning</strong> and <strong>Slide Coding</strong>, while lighter/faster ones suit <strong>Brief Extraction</strong> and <strong>Review</strong>.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Settings;