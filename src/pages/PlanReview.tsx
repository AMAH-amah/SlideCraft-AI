import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ListOrdered, ChevronLeft, ChevronRight, Sparkles, Pencil, Check, X, Trash2, Plus, GripVertical } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/Toast';

export default function PlanReview() {
  const navigate = useNavigate();
  const toast = useToast();
  const { presentationPlan, setPresentationPlan, resetSlides, setStep } = useAppStore();
  const [editingSlide, setEditingSlide] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editContent, setEditContent] = useState('');

  if (!presentationPlan) {
    return (
      <div className="flex items-center justify-center h-full bg-base">
        <div className="text-center">
          <ListOrdered className="w-12 h-12 text-ghost mx-auto mb-4" />
          <p className="text-secondary">No plan created yet</p>
          <button onClick={() => navigate('/brief-review')} className="mt-4 text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1 mx-auto">
            <ChevronLeft className="w-4 h-4" /> Back to brief
          </button>
        </div>
      </div>
    );
  }

  const startEditSlide = (slide: typeof presentationPlan.slides[0]) => {
    setEditingSlide(slide.slideNumber);
    setEditTitle(slide.title);
    setEditPurpose(slide.purpose);
    setEditContent(Array.isArray(slide.content) ? slide.content.join('\n') : String(slide.content));
  };

  const commitEditSlide = () => {
    if (editingSlide === null) return;
    const updated = {
      ...presentationPlan,
      slides: presentationPlan.slides.map(s =>
        s.slideNumber === editingSlide
          ? { ...s, title: editTitle, purpose: editPurpose, content: editContent.split('\n').filter(Boolean) }
          : s
      ),
    };
    setPresentationPlan(updated);
    setEditingSlide(null);
  };

  const removeSlide = (num: number) => {
    const updated = {
      ...presentationPlan,
      slides: presentationPlan.slides.filter(s => s.slideNumber !== num).map((s, i) => ({ ...s, slideNumber: i + 1 })),
    };
    setPresentationPlan(updated);
    toast.info('Slide removed');
  };

  const addSlide = () => {
    const newSlide = {
      slideNumber: presentationPlan.slides.length + 1,
      title: 'New Slide',
      purpose: 'Define the purpose',
      content: ['Add content here'],
      layout: 'default',
      visualIdea: '',
    };
    setPresentationPlan({ ...presentationPlan, slides: [...presentationPlan.slides, newSlide] });
    toast.success('Slide added');
  };

  const moveSlide = (from: number, direction: 'up' | 'down') => {
    const slides = [...presentationPlan.slides];
    const idx = slides.findIndex(s => s.slideNumber === from);
    const target = direction === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= slides.length) return;
    [slides[idx], slides[target]] = [slides[target], slides[idx]];
    const renum = slides.map((s, i) => ({ ...s, slideNumber: i + 1 }));
    setPresentationPlan({ ...presentationPlan, slides: renum });
  };

  const handleProceed = () => {
    resetSlides(presentationPlan.slides.length);
    setStep('generate');
    navigate('/generate');
    toast.info('Pipeline ready', `${presentationPlan.slides.length} slides queued for generation.`);
  };

  return (
    <div className="h-full overflow-y-auto bg-base">
      <div className="max-w-4xl mx-auto px-6 py-10">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center">
              <ListOrdered className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-primary">Review Presentation Plan</h1>
              <p className="text-sm text-secondary">Reorder, edit, add, or remove slides before generation.</p>
            </div>
          </div>

          {/* Plan meta */}
          <div className="mt-6 flex flex-wrap gap-3">
            <span className="px-3 py-1.5 rounded-lg bg-surface border border-subtle text-xs text-secondary">
              <strong className="text-primary">{presentationPlan.title}</strong>
            </span>
            {presentationPlan.theme && (
              <span className="px-3 py-1.5 rounded-lg bg-surface border border-subtle text-xs text-secondary">
                Theme: {presentationPlan.theme}
              </span>
            )}
            <span className="px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-400 font-semibold">
              {presentationPlan.slides.length} slides
            </span>
          </div>
        </motion.div>

        {/* Slide List */}
        <div className="space-y-3 mb-8">
          {presentationPlan.slides.map((slide, idx) => (
            <motion.div key={slide.slideNumber} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.04 }}
              className={`group rounded-xl border transition-colors ${editingSlide === slide.slideNumber ? 'bg-surface border-blue-500/40' : 'bg-surface/50 border-subtle hover:border-default'}`}>

              {editingSlide === slide.slideNumber ? (
                <div className="p-5 space-y-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-mono text-faint">#{slide.slideNumber}</span>
                    <span className="text-xs text-blue-400 font-semibold">Editing</span>
                  </div>
                  <input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="Slide title"
                    className="w-full bg-base border border-default rounded-lg px-3 py-2 text-sm text-primary outline-none focus:border-blue-500" />
                  <input value={editPurpose} onChange={e => setEditPurpose(e.target.value)} placeholder="Purpose"
                    className="w-full bg-base border border-default rounded-lg px-3 py-2 text-sm text-primary outline-none focus:border-blue-500" />
                  <textarea value={editContent} onChange={e => setEditContent(e.target.value)} rows={3} placeholder="Content points (one per line)"
                    className="w-full bg-base border border-default rounded-lg px-3 py-2 text-sm text-primary outline-none focus:border-blue-500 resize-none font-mono" />
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => setEditingSlide(null)} className="px-3 py-1.5 text-xs text-secondary hover:text-primary rounded-lg hover:bg-elevated"><X className="w-3.5 h-3.5 inline mr-1" />Cancel</button>
                    <button onClick={commitEditSlide} className="px-3 py-1.5 text-xs text-emerald-400 hover:bg-emerald-500/10 rounded-lg font-semibold"><Check className="w-3.5 h-3.5 inline mr-1" />Save</button>
                  </div>
                </div>
              ) : (
                <div className="p-5 flex items-start gap-4">
                  {/* Reorder grip */}
                  <div className="flex flex-col gap-0.5 mt-1">
                    <button onClick={() => moveSlide(slide.slideNumber, 'up')} disabled={idx === 0}
                      className="p-0.5 text-ghost hover:text-secondary disabled:opacity-20 transition-colors">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path d="M5 12l5-5 5 5H5z"/></svg>
                    </button>
                    <GripVertical className="w-3.5 h-3.5 text-ghost" />
                    <button onClick={() => moveSlide(slide.slideNumber, 'down')} disabled={idx === presentationPlan.slides.length - 1}
                      className="p-0.5 text-ghost hover:text-secondary disabled:opacity-20 transition-colors">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path d="M5 8l5 5 5-5H5z"/></svg>
                    </button>
                  </div>

                  {/* Slide number */}
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/15 to-purple-500/15 flex items-center justify-center shrink-0">
                    <span className="text-sm font-bold text-blue-400">{slide.slideNumber}</span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-primary mb-1">{slide.title}</h3>
                    <p className="text-xs text-secondary mb-2">{slide.purpose}</p>
                    {Array.isArray(slide.content) && (
                      <div className="flex flex-wrap gap-1.5">
                        {slide.content.slice(0, 4).map((c, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-md bg-elevated text-[10px] text-secondary">{c}</span>
                        ))}
                        {slide.content.length > 4 && <span className="text-[10px] text-faint">+{slide.content.length - 4} more</span>}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button onClick={() => startEditSlide(slide)} className="p-1.5 rounded-md hover:bg-elevated text-secondary hover:text-primary" title="Edit">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => removeSlide(slide.slideNumber)} className="p-1.5 rounded-md hover:bg-red-500/10 text-secondary hover:text-red-400" title="Remove">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ))}

          {/* Add slide */}
          <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={addSlide}
            className="w-full py-4 rounded-xl border-2 border-dashed border-default hover:border-blue-500/40 text-faint hover:text-blue-400 flex items-center justify-center gap-2 text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Add Slide
          </motion.button>
        </div>

        {/* Actions */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          className="flex items-center justify-between pt-4 border-t border-subtle">
          <button onClick={() => { setStep('brief'); navigate('/brief-review'); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-secondary hover:text-primary hover:bg-elevated transition-colors">
            <ChevronLeft className="w-4 h-4" /> Back to Brief
          </button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={handleProceed}
            className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 transition-all">
            <Sparkles className="w-4 h-4" /> Start Generation
            <ChevronRight className="w-4 h-4" />
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
