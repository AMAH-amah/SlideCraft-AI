import { motion } from 'framer-motion';
import {
  MessageSquare,
  FileText,
  ListOrdered,
  Zap,
  Eye,
  Check,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const steps = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'brief', label: 'Brief', icon: FileText },
  { id: 'plan', label: 'Plan', icon: ListOrdered },
  { id: 'generate', label: 'Generate', icon: Zap },
  { id: 'preview', label: 'Preview', icon: Eye },
] as const;

const stepOrder = steps.map((s) => s.id);

export default function StepIndicator() {
  const currentStep = useAppStore((s) => s.currentStep);
  const currentIndex = stepOrder.indexOf(currentStep);

  return (
    <div className="flex items-center gap-1 px-2">
      {steps.map((step, idx) => {
        const isActive = idx === currentIndex;
        const isCompleted = idx < currentIndex;
        const Icon = step.icon;

        return (
          <div key={step.id} className="flex items-center">
            {/* Step node */}
            <div className="flex items-center gap-1.5 relative">
              <motion.div
                className={`
                  w-7 h-7 rounded-lg flex items-center justify-center transition-colors duration-300
                  ${isActive
                    ? 'bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/40'
                    : isCompleted
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-elevated text-muted'
                  }
                `}
                animate={isActive ? { scale: [1, 1.08, 1] } : {}}
                transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
              >
                {isCompleted ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Icon className="w-3.5 h-3.5" />
                )}
              </motion.div>
              <span
                className={`text-[10px] font-semibold tracking-wide hidden md:block ${
                  isActive ? 'text-blue-400' : isCompleted ? 'text-emerald-400/70' : 'text-ghost'
                }`}
              >
                {step.label}
              </span>
            </div>

            {/* Connector line */}
            {idx < steps.length - 1 && (
              <div className="w-4 md:w-6 h-[2px] mx-1 rounded-full overflow-hidden bg-elevated">
                <motion.div
                  className="h-full bg-emerald-500/60 rounded-full"
                  initial={{ width: '0%' }}
                  animate={{ width: isCompleted ? '100%' : '0%' }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
