import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { CheckCircle2, Circle, Loader2, AlertCircle, MessageSquare, FileText, ListOrdered, Code2, Eye, Home, ChevronLeft, ChevronRight, PanelLeftClose, PanelLeft } from 'lucide-react';

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { slides, currentStep, setStep } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);

  const steps = [
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4" />, path: '/chat' },
    { id: 'brief', label: 'Brief', icon: <FileText className="w-4 h-4" />, path: '/brief-review' },
    { id: 'plan', label: 'Plan', icon: <ListOrdered className="w-4 h-4" />, path: '/plan-review' },
    { id: 'generate', label: 'Generate', icon: <Code2 className="w-4 h-4" />, path: '/generate' },
    { id: 'preview', label: 'Preview', icon: <Eye className="w-4 h-4" />, path: '/preview' },
  ];

  const stepOrder = ['chat', 'brief', 'plan', 'generate', 'preview'];

  const handleStepClick = (stepId: string, path: string) => {
    const currentIndex = stepOrder.indexOf(currentStep);
    const targetIndex = stepOrder.indexOf(stepId);
    if (targetIndex <= currentIndex) {
      setStep(stepId as typeof currentStep);
      navigate(path);
    }
  };

  if (collapsed) {
    return (
      <aside className="w-12 border-r border-subtle bg-base hidden lg:flex flex-col items-center py-3">
        <button onClick={() => setCollapsed(false)} className="p-1.5 rounded-lg text-faint hover:text-primary hover:bg-elevated transition-colors mb-4">
          <PanelLeft className="w-4 h-4" />
        </button>
        {steps.map((step) => {
          const isActive = currentStep === step.id;
          const isCompleted = stepOrder.indexOf(currentStep) > stepOrder.indexOf(step.id);
          return (
            <button key={step.id} onClick={() => handleStepClick(step.id, step.path)} title={step.label}
              className={`p-2 rounded-lg mb-1 transition-colors ${isActive ? 'bg-blue-500/10 text-blue-400' : isCompleted ? 'text-emerald-400/70' : 'text-ghost'}`}>
              {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : step.icon}
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside className="w-56 border-r border-subtle bg-base flex flex-col hidden lg:flex">
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <button onClick={() => navigate('/')}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-faint hover:text-primary hover:bg-elevated transition-colors text-xs">
          <Home className="w-3.5 h-3.5" /> Dashboard
        </button>
        <button onClick={() => setCollapsed(true)} className="p-1.5 rounded-lg text-secondary hover:text-primary hover:bg-elevated transition-colors">
          <PanelLeftClose className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-4 pt-2 pb-4">
        <h2 className="text-[10px] font-semibold text-secondary uppercase tracking-widest mb-4">Pipeline</h2>
        <div className="space-y-0.5">
          {steps.map((step, idx) => {
            const isActive = currentStep === step.id;
            const isCompleted = stepOrder.indexOf(currentStep) > stepOrder.indexOf(step.id);
            const isAccessible = stepOrder.indexOf(step.id) <= stepOrder.indexOf(currentStep);
            return (
              <div key={step.id}>
                <button onClick={() => isAccessible && handleStepClick(step.id, step.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all
                    ${isActive ? 'bg-blue-500/10 text-blue-400' :
                      isCompleted ? 'text-secondary hover:bg-elevated hover:text-primary' :
                      isAccessible ? 'text-faint hover:bg-elevated' : 'text-ghost cursor-not-allowed'}`}>
                  <div className={`w-6 h-6 rounded-md flex items-center justify-center text-xs shrink-0
                    ${isActive ? 'bg-blue-500/20 text-blue-400' : isCompleted ? 'bg-emerald-500/10 text-emerald-400' : 'bg-elevated text-muted'}`}>
                    {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5" /> : step.icon}
                  </div>
                  <span className="text-xs font-medium">{step.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <div className="ml-[18px] h-2.5 flex items-center">
                    <div className={`w-[2px] h-full rounded-full transition-colors ${isCompleted ? 'bg-emerald-500/30' : 'bg-muted'}`} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Slide Queue */}
      {slides.length > 0 && (
        <div className="mt-1 px-4 flex-1 overflow-y-auto pb-4 border-t border-subtle pt-3">
          <h2 className="text-[10px] font-semibold text-secondary uppercase tracking-widest mb-2">
            Slides ({slides.filter(s => s.status === 'approved').length}/{slides.length})
          </h2>
          <div className="space-y-1">
            {slides.map((slide) => (
              <div key={slide.slideNumber}
                className="px-2.5 py-1.5 rounded-lg bg-surface border border-subtle flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono text-ghost shrink-0">{slide.slideNumber}</span>
                  <span className="text-[11px] text-secondary truncate font-medium">{slide.slideTitle}</span>
                </div>
                <div className="shrink-0 ml-2">
                  {slide.status === 'approved' && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                  {slide.status === 'generating' && <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />}
                  {slide.status === 'reviewing' && <Loader2 className="w-3 h-3 text-purple-500 animate-spin" />}
                  {slide.status === 'fixing' && <AlertCircle className="w-3 h-3 text-orange-500" />}
                  {slide.status === 'pending' && <Circle className="w-2.5 h-2.5 text-muted" />}
                  {slide.status === 'failed' && <AlertCircle className="w-3 h-3 text-red-500" />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
