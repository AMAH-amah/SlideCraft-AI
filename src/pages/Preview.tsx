import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Editor from '@monaco-editor/react';
import { ChevronLeft, ChevronRight, Code2, Eye, RefreshCw, CheckCircle2, Loader2, AlertCircle, Download, Maximize, Minimize, FileText, Presentation } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateSlide, reviewSlide, fixSlide } from '../services/api';
import { extractJSON } from '../utils/parseJSON';
import { useToast } from '../components/Toast';
import LivePreview from '../components/LivePreview';

const Preview = () => {
  const { slides, presentationPlan, models, updateSlide, currentProjectName } = useAppStore();
  const toast = useToast();

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  useEffect(() => {
    if (currentSlideIndex >= slides.length && slides.length > 0) {
      setCurrentSlideIndex(slides.length - 1);
    }
  }, [slides.length, currentSlideIndex]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setCurrentSlideIndex(i => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight') setCurrentSlideIndex(i => Math.min(slides.length - 1, i + 1));
      else if (e.key === 'Escape') setIsFullscreen(false);
      else if (e.key === 'F5') { e.preventDefault(); setIsFullscreen(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [slides.length]);

  const currentSlide = slides[currentSlideIndex];

  const regenerateSlide = async (slideNum: number) => {
    if (!presentationPlan || isQueueRunning) return;
    setIsQueueRunning(true);
    const planSlide = presentationPlan.slides.find(s => s.slideNumber === slideNum);
    const prevSlides = slides.filter(s => s.slideNumber < slideNum && s.status === 'approved');
    const prevSummary = prevSlides.length > 0 ? prevSlides.map(s => `Slide ${s.slideNumber}: ${s.slideTitle}`).join('; ') : 'First slide.';
    const previousSlideCode = prevSlides.length > 0 ? prevSlides[prevSlides.length - 1].code : null;

    try {
      updateSlide(slideNum, { status: 'generating' });
      const genResponse = await generateSlide(models.slideCodeModel, presentationPlan, slideNum, prevSummary, previousSlideCode);
      const genData = extractJSON(genResponse.choices[0].message.content) as any;
      updateSlide(slideNum, { code: genData.code, slideTitle: genData.slideTitle || '', status: 'reviewing' });

      const revResponse = await reviewSlide(models.reviewModel, genData.code, planSlide);
      const revData = extractJSON(revResponse.choices[0].message.content) as any;

      if (revData.status === 'needs_fix') {
        updateSlide(slideNum, { status: 'fixing', issues: revData.issues });
        const fixResponse = await fixSlide(models.fixerModel, genData.code, revData.issues, revData.suggestions || []);
        const fixData = extractJSON(fixResponse.choices[0].message.content) as any;
        updateSlide(slideNum, { code: fixData.code, status: 'approved' });
      } else {
        updateSlide(slideNum, { status: 'approved' });
      }
      toast.success(`Slide ${slideNum} regenerated`);
    } catch (error) {
      updateSlide(slideNum, { status: 'failed' });
      toast.error(`Slide ${slideNum} failed`, error instanceof Error ? error.message : 'Unknown error');
    }
    setIsQueueRunning(false);
  };

  const handleCodeChange = (value: string | undefined) => {
    if (value && currentSlide) updateSlide(currentSlide.slideNumber, { code: value });
  };

  // ── دالة مشتركة: تحوّل كل سلايد HTML إلى صورة (تُستخدم من PDF وPPTX معًا) ──
  const renderSlidesToImages = async (): Promise<string[]> => {
    const images: string[] = [];
    const { default: html2canvas } = await import('html2canvas');

    for (let i = 0; i < slides.length; i++) {
      const slideData = slides[i];
      if (!slideData.code) continue;

      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:720px;border:none;opacity:0;pointer-events:none;';
      iframe.sandbox.add('allow-scripts');
      iframe.sandbox.add('allow-same-origin');
      document.body.appendChild(iframe);

      const exportHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1280">
  <script src="https://cdn.tailwindcss.com"><\/script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    html, body { width: 1280px; height: 720px; margin: 0; padding: 0; font-family: 'Inter', sans-serif; overflow: hidden; }
    * { box-sizing: border-box; }
    *, *::before, *::after {
      animation-delay: 0s !important;
      animation-duration: 0s !important;
      animation-fill-mode: forwards !important;
      animation-play-state: paused !important;
      transition-delay: 0s !important;
      transition-duration: 0s !important;
    }
    [style*="opacity: 0"], [style*="opacity:0"] {
      opacity: 1 !important;
    }
    .bg-clip-text, [class*="bg-clip-text"],
    .text-transparent[class*="bg-gradient"] {
      -webkit-background-clip: unset !important;
      background-clip: unset !important;
      color: inherit !important;
      -webkit-text-fill-color: unset !important;
    }
  </style>
  <script>
    (function check() {
      if (window.tailwind) {
        window.__TAILWIND_READY = true;
      } else {
        setTimeout(check, 50);
      }
    })();
  <\/script>
</head>
<body>${slideData.code}</body>
</html>`;

      iframe.srcdoc = exportHtml;

      await new Promise<void>((resolve) => {
        iframe.onload = async () => {
          const iframeWin = iframe.contentWindow as any;
          let attempts = 0;
          while (!iframeWin?.__TAILWIND_READY && attempts < 60) {
            await new Promise(r => setTimeout(r, 100));
            attempts++;
          }
          await new Promise(r => setTimeout(r, 800));
          resolve();
        };
      });

      const iframeDoc = iframe.contentDocument;
      if (iframeDoc && iframeDoc.body) {
        const allEls = iframeDoc.body.querySelectorAll('*');
        allEls.forEach((el: Element) => {
          const cs = iframeDoc.defaultView!.getComputedStyle(el);
          const bgClip = cs.getPropertyValue('-webkit-background-clip') || cs.getPropertyValue('background-clip');
          if (bgClip === 'text') {
            const htmlEl = el as HTMLElement;
            const bg = cs.backgroundImage;
            const colorMatch = bg.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/);
            htmlEl.style.setProperty('-webkit-background-clip', 'unset', 'important');
            htmlEl.style.setProperty('background-clip', 'unset', 'important');
            htmlEl.style.setProperty('-webkit-text-fill-color', 'unset', 'important');
            htmlEl.style.setProperty('background-image', 'none', 'important');
            htmlEl.style.setProperty('color', colorMatch ? colorMatch[0] : '#ffffff', 'important');
          }
          const opacity = cs.opacity;
          if (parseFloat(opacity) < 1) {
            (el as HTMLElement).style.setProperty('opacity', '1', 'important');
          }
        });

        const canvas = await html2canvas(iframeDoc.body, {
          useCORS: true,
          allowTaint: true,
          scale: 2,
          width: 1280,
          height: 720,
          backgroundColor: null,
        });

        images.push(canvas.toDataURL('image/png'));
      }

      document.body.removeChild(iframe);
    }

    return images;
  };

  const handleExportPDF = async () => {
    setShowExportMenu(false);
    try {
      const { default: jsPDF } = await import('jspdf');

      setIsExporting(true);
      toast.info('Exporting PDF...', `Rendering ${slides.filter(s => s.code).length} slides. Please wait.`);

      const PDF_W = 338.67;
      const PDF_H = 190.5;
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [PDF_W, PDF_H] });

      const images = await renderSlidesToImages();

      images.forEach((imgData, idx) => {
        if (idx > 0) pdf.addPage([PDF_W, PDF_H], 'landscape');
        pdf.addImage(imgData, 'PNG', 0, 0, PDF_W, PDF_H);
      });

      setIsExporting(false);
      pdf.save(`${currentProjectName || 'PitchForge'}_Presentation.pdf`);
      toast.success('Exported!', 'PDF downloaded successfully.');
    } catch (err) {
      setIsExporting(false);
      toast.error('Export failed', err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleExportPPTX = async () => {
    setShowExportMenu(false);
    try {
      const PptxGenJS = (await import('pptxgenjs')).default;

      setIsExporting(true);
      toast.info('Exporting PPTX...', `Rendering ${slides.filter(s => s.code).length} slides. Please wait.`);

      const images = await renderSlidesToImages();

      const pptx = new PptxGenJS();
      pptx.defineLayout({ name: 'PITCHFORGE_16_9', width: 13.333, height: 7.5 });
      pptx.layout = 'PITCHFORGE_16_9';

      images.forEach((imgData) => {
        const slide = pptx.addSlide();
        slide.addImage({ data: imgData, x: 0, y: 0, w: 13.333, h: 7.5 });
      });

      setIsExporting(false);
      await pptx.writeFile({ fileName: `${currentProjectName || 'PitchForge'}_Presentation.pptx` });
      toast.success('Exported!', 'PowerPoint file downloaded successfully.');
    } catch (err) {
      setIsExporting(false);
      toast.error('Export failed', err instanceof Error ? err.message : 'Unknown error');
    }
  };

  // Fullscreen mode
  if (isFullscreen && currentSlide?.code) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#0a0f1d] flex flex-col items-center justify-center">
        <div className="w-full h-full relative">
          <LivePreview code={currentSlide.code} onChange={handleCodeChange} />
        </div>
        <div className="absolute bottom-6 flex items-center gap-6 px-6 py-3 bg-white/10 backdrop-blur-xl rounded-full border border-white/20">
          <button onClick={() => setCurrentSlideIndex(i => Math.max(0, i - 1))} disabled={currentSlideIndex === 0}
            className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 text-white"><ChevronLeft className="w-5 h-5" /></button>
          <span className="text-white font-mono text-sm">{currentSlideIndex + 1} / {slides.length}</span>
          <button onClick={() => setCurrentSlideIndex(i => Math.min(slides.length - 1, i + 1))} disabled={currentSlideIndex === slides.length - 1}
            className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 text-white"><ChevronRight className="w-5 h-5" /></button>
          <div className="w-px h-5 bg-white/20" />
          <button onClick={() => setIsFullscreen(false)} className="p-2 rounded-full hover:bg-white/10 text-white"><Minimize className="w-4 h-4" /></button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full bg-base overflow-hidden">
      {/* Left sidebar — slide list */}
      <div className="w-48 border-r border-subtle bg-surface/20 overflow-y-auto flex flex-col">
        <div className="p-3 border-b border-subtle space-y-2">
          <button onClick={() => regenerateSlide(currentSlide?.slideNumber ?? 1)}
            disabled={isQueueRunning || !currentSlide} title="Regenerate current slide"
            className="w-full py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-muted disabled:text-faint text-primary rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all">
            {isQueueRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {isQueueRunning ? 'Working...' : 'Regenerate'}
          </button>
        </div>
        <div className="p-2 space-y-1 flex-1 overflow-y-auto">
          {slides.map((slide, index) => (
            <button key={slide.slideNumber} onClick={() => setCurrentSlideIndex(index)}
              className={`w-full text-left p-2.5 rounded-lg transition-all group
                ${currentSlideIndex === index ? 'bg-blue-600/10 border border-blue-500/40' : 'hover:bg-elevated border border-transparent'}`}>
              <div className="flex items-center justify-between mb-0.5">
                <span className={`text-[9px] font-mono ${currentSlideIndex === index ? 'text-blue-400' : 'text-faint'}`}>SLIDE {slide.slideNumber}</span>
                {slide.status === 'approved' && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                {(slide.status === 'generating' || slide.status === 'reviewing' || slide.status === 'fixing') && <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />}
                {slide.status === 'failed' && <AlertCircle className="w-3 h-3 text-red-500" />}
              </div>
              <p className={`text-[11px] font-medium truncate ${currentSlideIndex === index ? 'text-primary' : 'text-secondary'}`}>{slide.slideTitle || 'Untitled'}</p>
            </button>
          ))}
          {slides.length === 0 && (
            <div className="text-center py-8 text-faint">
              <p className="text-xs">No slides yet.</p>
            </div>
          )}
        </div>
      </div>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="h-12 border-b border-subtle flex items-center justify-between px-4 glass-dark overflow-visible relative z-30">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-semibold text-primary truncate max-w-[180px]">{currentSlide?.slideTitle || 'Select a slide'}</h2>
            <div className="flex bg-muted/80 p-0.5 rounded-lg">
              <button onClick={() => setViewMode('preview')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1.5 ${viewMode === 'preview' ? 'bg-elevated text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}>
                <Eye className="w-3 h-3" /> Preview
              </button>
              <button onClick={() => setViewMode('code')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1.5 ${viewMode === 'code' ? 'bg-elevated text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}>
                <Code2 className="w-3 h-3" /> Code
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button onClick={() => setIsFullscreen(true)} disabled={!currentSlide?.code} title="Fullscreen (F5)"
              className="p-1.5 rounded-md text-secondary hover:text-primary hover:bg-elevated disabled:opacity-30 transition-colors">
              <Maximize className="w-4 h-4" />
            </button>

            {/* ── قائمة تصدير منسدلة (PDF / PPTX) ──────────────────────── */}
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(v => !v)}
                disabled={slides.filter(s => s.code).length === 0 || isExporting}
                title="Export presentation"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-secondary hover:text-primary hover:bg-elevated disabled:opacity-30 transition-colors"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span className="text-[11px] font-semibold">{isExporting ? 'Exporting...' : 'Export'}</span>
              </button>

              <AnimatePresence>
                {showExportMenu && !isExporting && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowExportMenu(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="absolute right-0 top-full mt-1.5 w-40 glass-card rounded-xl border border-subtle shadow-xl z-20 overflow-hidden"
                    >
                      <button
                        onClick={handleExportPDF}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-secondary hover:text-primary hover:bg-elevated transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-red-400" /> Download as PDF
                      </button>
                      <button
                        onClick={handleExportPPTX}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-secondary hover:text-primary hover:bg-elevated transition-colors border-t border-subtle"
                      >
                        <Presentation className="w-3.5 h-3.5 text-orange-400" /> Download as PPTX
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="h-4 w-px bg-subtle mx-1" />
            <button disabled={currentSlideIndex === 0} onClick={() => setCurrentSlideIndex(i => i - 1)}
              className="p-1.5 text-secondary hover:text-primary disabled:text-ghost transition-colors"><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-[11px] font-mono text-secondary">{slides.length > 0 ? `${currentSlideIndex + 1}/${slides.length}` : '–'}</span>
            <button disabled={currentSlideIndex === slides.length - 1 || slides.length === 0} onClick={() => setCurrentSlideIndex(i => i + 1)}
              className="p-1.5 text-secondary hover:text-primary disabled:text-ghost transition-colors"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 relative overflow-hidden bg-[#0a0f1d]">
          <AnimatePresence mode="wait">
            {viewMode === 'preview' ? (
              <motion.div key={`preview-${currentSlideIndex}`} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.02 }}
                className="w-full h-full p-6 flex items-center justify-center">
                {currentSlide?.code ? (
                  <div className="w-full h-full max-w-5xl aspect-video glass-dark rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center justify-center relative">
                    <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[9px] font-bold border border-emerald-500/20 uppercase tracking-widest backdrop-blur-md">Live</span>
                    </div>
                    <div className="w-full h-full relative"><LivePreview code={currentSlide.code} onChange={handleCodeChange} /></div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-faint">
                    {currentSlide?.status === 'generating' ? (
                      <><Loader2 className="w-12 h-12 animate-spin mb-4 text-blue-500" /><p className="text-sm">Forging slide {currentSlide.slideNumber}...</p></>
                    ) : (
                      <><Eye className="w-12 h-12 mb-4 opacity-20" /><p className="text-sm">Generate this slide to preview it</p></>
                    )}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div key={`code-${currentSlideIndex}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full h-full">
                <Editor height="100%" defaultLanguage="javascript" theme="vs-dark"
                  value={currentSlide?.code || '// No code generated yet'}
                  onChange={handleCodeChange}
                  options={{ minimap: { enabled: false }, fontSize: 13, wordWrap: 'on', padding: { top: 16 }, lineNumbers: 'on', renderWhitespace: 'selection' }} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default Preview;