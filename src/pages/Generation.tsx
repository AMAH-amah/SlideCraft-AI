import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, CheckCircle2, AlertCircle, Play, ChevronRight, ChevronLeft, Code2, Sparkles, RefreshCw, XCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateSlide, reviewSlide, fixSlide } from '../services/api';
import { extractJSON } from '../utils/parseJSON';
import { useToast } from '../components/Toast';
import { useNavigate } from 'react-router-dom';

const Generation = () => {
  const { slides, presentationPlan, models, updateSlide, setStep, enableReviewFix } = useAppStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [currentGeneratingIndex, setCurrentGeneratingIndex] = useState(-1);
  const [logs, setLogs] = useState<string[]>([]);
  const cancelRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // ── تتبّع الوقت الفعلي لكل سلايد مكتمل لحساب تقدير واقعي للوقت المتبقي ──
  const slideDurationsRef = useRef<number[]>([]);
  const currentSlideStartRef = useRef<number>(0);
  const [avgSlideSeconds, setAvgSlideSeconds] = useState<number | null>(null);

  const addLog = (message: string) => {
    setLogs(prev => [...prev.slice(-6), message]);
  };

  // Warn before leaving during generation
  useEffect(() => {
    if (!isQueueRunning) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isQueueRunning]);

  const handleCancel = () => {
    cancelRef.current = true;
    abortControllerRef.current?.abort();
    addLog("⏹ Cancelling immediately...");
    toast.warning('Cancelling', 'Generation stopped.');
  };

  const runQueue = async () => {
    if (!presentationPlan || isQueueRunning) return;
    setIsQueueRunning(true);
    cancelRef.current = false;
    slideDurationsRef.current = [];
    setAvgSlideSeconds(null);
    addLog("🚀 Starting generation pipeline...");

    const slideNumbers = useAppStore.getState().slides.map(s => s.slideNumber);

    for (let i = 0; i < slideNumbers.length; i++) {
      if (cancelRef.current) { addLog("⏹ Generation cancelled by user."); break; }

      const slideNum = slideNumbers[i];
      const freshSlide = useAppStore.getState().slides.find(s => s.slideNumber === slideNum);
      if (!freshSlide || freshSlide.status === 'approved') continue;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      currentSlideStartRef.current = Date.now();
      setCurrentGeneratingIndex(i);
      try {
        // 1. Generate
        addLog(`📝 Generating Slide ${i + 1}: ${freshSlide.slideTitle}`);
        updateSlide(slideNum, { status: 'generating' });

        const prevSlides = useAppStore.getState().slides.filter(s => s.slideNumber < slideNum && s.status === 'approved');
        const prevSummary = prevSlides.length > 0
          ? prevSlides.map(s => `Slide ${s.slideNumber}: ${s.slideTitle}`).join('; ')
          : 'This is the first slide.';

        const previousSlideCode = prevSlides.length > 0 ? prevSlides[prevSlides.length - 1].code : null;

        const genResponse = await generateSlide(models.slideCodeModel, presentationPlan, slideNum, prevSummary, previousSlideCode, controller.signal);
        const genData = extractJSON(genResponse.choices[0].message.content);
        updateSlide(slideNum, {
          code: (genData as any).code,
          slideTitle: (genData as any).slideTitle || freshSlide.slideTitle,
          status: enableReviewFix ? 'reviewing' : 'approved',
        });

        // 2. Review + Fix (optional)
        if (enableReviewFix) {
          addLog(`🔍 Reviewing Slide ${i + 1}...`);
          const planSlide = presentationPlan.slides.find(s => s.slideNumber === slideNum);
          const revResponse = await reviewSlide(models.reviewModel, (genData as any).code, planSlide, controller.signal);
          const revData = extractJSON(revResponse.choices[0].message.content);

          if ((revData as any).status === 'needs_fix') {
            addLog(`🛠 Fixing Slide ${i + 1}: ${(revData as any).issues?.[0] || 'issues found'}`);
            updateSlide(slideNum, { status: 'fixing', issues: (revData as any).issues });

            // 3. Fix
            const fixResponse = await fixSlide(models.fixerModel, (genData as any).code, (revData as any).issues, (revData as any).suggestions || [], controller.signal);
            const fixData = extractJSON(fixResponse.choices[0].message.content);
            updateSlide(slideNum, { code: (fixData as any).code, status: 'approved' });
          } else {
            updateSlide(slideNum, { status: 'approved' });
          }
        }

        // ── تسجيل الوقت الفعلي المستغرق لهذا السلايد ─────────────────────
        const elapsedSec = (Date.now() - currentSlideStartRef.current) / 1000;
        slideDurationsRef.current.push(elapsedSec);
        const avg = slideDurationsRef.current.reduce((a, b) => a + b, 0) / slideDurationsRef.current.length;
        setAvgSlideSeconds(avg);

        addLog(`✅ Slide ${i + 1} approved! (${Math.round(elapsedSec)}s)`);
      } catch (error: any) {
        const wasCancelled = error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || cancelRef.current;

        if (wasCancelled) {
          addLog(`⏹ Slide ${i + 1} generation cancelled.`);
          updateSlide(slideNum, { status: 'pending' });
          break;
        }

        // ── نُسجّل وقت المحاولة الفاشلة أيضًا — لا نتجاهلها في المتوسط ────
        const elapsedSec = (Date.now() - currentSlideStartRef.current) / 1000;
        slideDurationsRef.current.push(elapsedSec);
        const avg = slideDurationsRef.current.reduce((a, b) => a + b, 0) / slideDurationsRef.current.length;
        setAvgSlideSeconds(avg);

        console.error(`Error generating slide ${slideNum}:`, error);
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        addLog(`❌ Error on Slide ${i + 1}: ${errMsg}`);
        updateSlide(slideNum, { status: 'failed' });
        toast.error(`Slide ${i + 1} failed`, errMsg);
        continue;
      }
    }

    const failedCount = useAppStore.getState().slides.filter(s => s.status === 'failed').length;
    if (cancelRef.current) {
      addLog("⏹ Generation stopped by user.");
    } else if (failedCount > 0) {
      addLog(`⚠️ Completed with ${failedCount} failed slide(s).`);
      toast.warning('Generation finished with errors', `${failedCount} slide(s) failed and can be retried individually.`);
    } else {
      addLog("✨ All slides generated successfully!");
      toast.success('Generation complete!', 'All slides are ready for preview.');
    }

    setIsQueueRunning(false);
    setCurrentGeneratingIndex(-1);
    abortControllerRef.current = null;

    if (!cancelRef.current && failedCount === 0) {
      setTimeout(() => {
        setStep('preview');
        navigate('/preview');
      }, 1500);
    }
  };

  const completedCount = slides.filter(s => s.status === 'approved').length;
  const progress = slides.length > 0 ? (completedCount / slides.length) * 100 : 0;
  const remainingSlides = slides.length - completedCount;

  // ── تقدير الوقت المتبقي: يعتمد على المتوسط الفعلي المقيس إن توفر، ─────
  // ── وإلا على تخمين مبدئي معقول يراعي تفعيل Review & Fix من عدمه ───────
  const estimatedMinutesLabel = (() => {
    if (remainingSlides <= 0) return '0';
    if (avgSlideSeconds !== null) {
      const totalSec = avgSlideSeconds * remainingSlides;
      const minutes = totalSec / 60;
      return minutes < 1 ? '< 1' : String(Math.ceil(minutes));
    }
    // تخمين مبدئي قبل اكتمال أي سلايد فعليًا — تقريبي وسيُستبدل بالقياس الحقيقي فورًا
    const roughSecPerSlide = enableReviewFix ? 90 : 35;
    const minutes = (roughSecPerSlide * remainingSlides) / 60;
    return minutes < 1 ? '< 1' : String(Math.ceil(minutes));
  })();

  return (
    <div className="flex flex-col h-full bg-base p-6 md:p-10 overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full space-y-8">
        {/* Header */}
        <div className="flex justify-between items-end">
          <div>
            <h1 className="text-3xl font-bold text-primary flex items-center gap-3">
              <Sparkles className="w-7 h-7 text-blue-500" />
              Forging Presentation
            </h1>
            <p className="text-secondary mt-2 text-sm">AI is building your slides using the strategy plan</p>
          </div>
          <div className="text-right">
            <span className="text-4xl font-mono font-bold gradient-text-brand">{Math.round(progress)}%</span>
            <p className="text-[10px] text-secondary uppercase tracking-widest mt-1">Progress</p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-3 w-full bg-surface rounded-full overflow-hidden border border-subtle p-0.5">
          <motion.div
            className="h-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-500 rounded-full relative overflow-hidden"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ type: "spring", stiffness: 50, damping: 20 }}
          >
            <div className="absolute inset-0 animate-shimmer" />
          </motion.div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Status Card */}
          <div className="md:col-span-2 glass-card rounded-2xl p-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-5"><Code2 className="w-32 h-32 text-blue-500" /></div>

            <h2 className="text-sm font-semibold text-secondary mb-6 flex items-center gap-2 uppercase tracking-wider">
              <RefreshCw className={`w-4 h-4 ${isQueueRunning ? 'animate-spin' : ''}`} />
              Active Status
            </h2>

            {currentGeneratingIndex !== -1 ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/20 flex items-center justify-center border border-blue-500/30 animate-pulse-glow">
                    <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-primary">Slide {currentGeneratingIndex + 1}</h3>
                    <p className="text-blue-400 font-medium text-sm">{slides[currentGeneratingIndex]?.slideTitle}</p>
                  </div>
                </div>

                {/* Log output */}
                <div className="bg-base/60 rounded-xl p-4 border border-subtle">
                  <p className="text-[10px] font-mono text-faint uppercase mb-2">Live Logs</p>
                  <div className="space-y-1">
                    {logs.map((log, i) => (
                      <motion.p key={`${i}-${log.slice(0, 20)}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        className="text-xs text-primary font-mono">
                        <span className="text-faint mr-2">&gt;</span>{log}
                      </motion.p>
                    ))}
                  </div>
                </div>

                <button onClick={handleCancel}
                  className="flex items-center gap-2 text-xs text-red-400 hover:text-red-300 transition-colors px-3 py-2 rounded-lg hover:bg-red-500/10">
                  <XCircle className="w-4 h-4" /> Cancel Generation
                </button>
              </div>
            ) : progress === 100 ? (
              <div className="text-center py-8">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200 }}
                  className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30 mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                </motion.div>
                <h3 className="text-2xl font-bold text-primary">Generation Complete!</h3>
                <p className="text-secondary mt-2 mb-6 text-sm">Your presentation is ready for preview.</p>
                <button onClick={() => { setStep('preview'); navigate('/preview'); }}
                  className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2 mx-auto">
                  Go to Preview <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center border border-blue-500/20 mx-auto mb-4">
                  <Play className="w-8 h-8 text-blue-400 ml-1" />
                </div>
                <h3 className="text-xl font-bold text-primary">Ready to Forge?</h3>
                <p className="text-secondary mt-2 mb-6 text-sm">Start the pipeline to build all {slides.length} slides.</p>
                <div className="flex gap-3 justify-center">
                  <button onClick={() => { setStep('plan'); navigate('/plan-review'); }}
                    className="px-5 py-3 rounded-xl text-sm font-medium text-secondary hover:text-primary hover:bg-elevated transition-colors flex items-center gap-2">
                    <ChevronLeft className="w-4 h-4" /> Edit Plan
                  </button>
                  <button onClick={runQueue}
                    className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2">
                    Start Generation <Sparkles className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Stats */}
          <div className="glass-card rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h2 className="text-[10px] font-semibold text-secondary uppercase tracking-widest mb-5">Queue Overview</h2>
              <div className="space-y-3">
                {[
                  { label: 'Total Slides', value: slides.length, color: 'text-primary' },
                  { label: 'Approved', value: completedCount, color: 'text-emerald-400' },
                  { label: 'Pending', value: slides.length - completedCount, color: 'text-secondary' },
                ].map(s => (
                  <div key={s.label} className="flex justify-between items-center">
                    <span className="text-secondary text-sm">{s.label}</span>
                    <span className={`font-mono font-bold ${s.color}`}>{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 p-4 rounded-xl bg-blue-500/5 border border-blue-500/10">
              <p className="text-[10px] text-blue-400 uppercase font-bold tracking-widest mb-1">
                Est. Time {avgSlideSeconds === null && remainingSlides > 0 ? '(rough guess)' : ''}
              </p>
              <p className="text-lg text-primary font-mono font-bold">~{estimatedMinutesLabel} min</p>
            </div>
          </div>
        </div>

        {/* Slide grid */}
        <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2">
          {slides.map((slide) => (
            <div key={slide.slideNumber}
              className={`p-2.5 rounded-xl border transition-all text-center
                ${slide.status === 'approved' ? 'bg-emerald-500/5 border-emerald-500/20' :
                  slide.status === 'generating' ? 'bg-blue-500/5 border-blue-500/40 animate-pulse-glow' :
                  slide.status === 'failed' ? 'bg-red-500/5 border-red-500/20' :
                  'bg-surface/50 border-default opacity-50'}`}>
              <div className="flex justify-between items-center mb-1">
                <span className="text-[9px] font-mono text-faint">#{slide.slideNumber}</span>
                {slide.status === 'approved' ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> :
                  slide.status === 'generating' ? <Loader2 className="w-3 h-3 text-blue-500 animate-spin" /> :
                  slide.status === 'failed' ? <AlertCircle className="w-3 h-3 text-red-500" /> :
                  <div className="w-3 h-3 rounded-full border border-default" />}
              </div>
              <p className="text-[9px] font-medium text-secondary truncate">{slide.slideTitle}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Generation;