import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { FileText, Users, Target, Palette, List, MessageSquare, Pencil, Check, X, ChevronRight, ChevronLeft, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { ClientBrief } from '../store/useAppStore';
import { useToast } from '../components/Toast';
import { createPlan } from '../services/api';
import { extractJSON } from '../utils/parseJSON';

const fields = [
  { key: 'projectTitle', label: 'Project Title', icon: <FileText className="w-4 h-4" />, type: 'text' },
  { key: 'clientName', label: 'Client Name', icon: <Users className="w-4 h-4" />, type: 'text' },
  { key: 'companyName', label: 'Company', icon: <Users className="w-4 h-4" />, type: 'text' },
  { key: 'topic', label: 'Topic', icon: <MessageSquare className="w-4 h-4" />, type: 'text' },
  { key: 'audience', label: 'Target Audience', icon: <Users className="w-4 h-4" />, type: 'text' },
  { key: 'goal', label: 'Goal', icon: <Target className="w-4 h-4" />, type: 'text' },
  { key: 'slideCount', label: 'Slide Count', icon: <List className="w-4 h-4" />, type: 'number' },
  { key: 'tone', label: 'Tone', icon: <MessageSquare className="w-4 h-4" />, type: 'text' },
  { key: 'visualStyle', label: 'Visual Style', icon: <Palette className="w-4 h-4" />, type: 'text' },
  { key: 'callToAction', label: 'Call to Action', icon: <Target className="w-4 h-4" />, type: 'text' },
  { key: 'keyPoints', label: 'Key Points', icon: <List className="w-4 h-4" />, type: 'list' },
  { key: 'requiredSections', label: 'Required Sections', icon: <List className="w-4 h-4" />, type: 'list' },
  { key: 'colors', label: 'Brand Colors', icon: <Palette className="w-4 h-4" />, type: 'colorList' },
] as const;

export default function BriefReview() {
  const navigate = useNavigate();
  const toast = useToast();
  const { clientBrief, setClientBrief, setPresentationPlan, resetSlides, setStep, models, setProjectName } = useAppStore();
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isCreatingPlan, setIsCreatingPlan] = useState(false);

  if (!clientBrief) {
    return (
      <div className="flex items-center justify-center h-full bg-base">
        <div className="text-center">
          <FileText className="w-12 h-12 text-ghost mx-auto mb-4" />
          <p className="text-secondary">No brief extracted yet</p>
          <button onClick={() => navigate('/chat')} className="mt-4 text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1 mx-auto">
            <ChevronLeft className="w-4 h-4" /> Back to chat
          </button>
        </div>
      </div>
    );
  }

  const startEdit = (key: string, val: unknown) => {
    setEditingField(key);
    setEditValue(Array.isArray(val) ? (val as string[]).join('\n') : String(val ?? ''));
  };

  const commitEdit = (key: string, type: string) => {
    const updated = { ...clientBrief } as Record<string, unknown>;
    if (type === 'number') updated[key] = parseInt(editValue) || 0;
    else if (type === 'list' || type === 'colorList') updated[key] = editValue.split('\n').map(s => s.trim()).filter(Boolean);
    else updated[key] = editValue;
    setClientBrief(updated as unknown as ClientBrief);
    setEditingField(null);
  };

  const handleProceed = async () => {
    setIsCreatingPlan(true);
    try {
      if (clientBrief.projectTitle) setProjectName(clientBrief.projectTitle);
      const resp = await createPlan(models.planningModel, clientBrief);
      const planData = extractJSON(resp.choices[0].message.content);
      setPresentationPlan(planData as any);
      resetSlides((planData as any).slides?.length ?? 0);
      setStep('plan');
      navigate('/plan-review');
      toast.success('Plan created!', 'Review the strategy before generating.');
    } catch (err) {
      toast.error('Failed to create plan', err instanceof Error ? err.message : 'Unknown error', { label: 'Retry', onClick: handleProceed });
    } finally {
      setIsCreatingPlan(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-base">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 flex items-center justify-center">
              <FileText className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-primary">Review Client Brief</h1>
              <p className="text-sm text-secondary">Verify the AI-extracted info. Click any field to edit.</p>
            </div>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          {fields.map((field, idx) => {
            const value = clientBrief[field.key as keyof ClientBrief];
            const isEditing = editingField === field.key;
            const isFullWidth = field.type === 'list' || field.type === 'colorList';
            return (
              <motion.div key={field.key} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.03 }}
                className={`group rounded-xl bg-surface border border-subtle hover:border-default transition-colors p-4 ${isFullWidth ? 'md:col-span-2' : ''}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-secondary">
                    {field.icon}
                    <span className="text-xs font-semibold uppercase tracking-wider">{field.label}</span>
                  </div>
                  {!isEditing && (
                    <button onClick={() => startEdit(field.key, value)} className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-elevated text-secondary hover:text-primary transition-all">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {isEditing ? (
                  <div className="flex gap-2">
                    {field.type === 'list' || field.type === 'colorList' ? (
                      <textarea autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} rows={4}
                        className="flex-1 bg-base border border-default rounded-lg px-3 py-2 text-sm text-primary outline-none focus:border-blue-500 resize-none font-mono" placeholder="One per line" />
                    ) : (
                      <input autoFocus type={field.type === 'number' ? 'number' : 'text'} value={editValue} onChange={e => setEditValue(e.target.value)}
                        className="flex-1 bg-base border border-default rounded-lg px-3 py-2 text-sm text-primary outline-none focus:border-blue-500" />
                    )}
                    <button onClick={() => commitEdit(field.key, field.type)} className="p-2 text-emerald-400 hover:bg-emerald-500/10 rounded-lg"><Check className="w-4 h-4" /></button>
                    <button onClick={() => setEditingField(null)} className="p-2 text-secondary hover:text-red-400 rounded-lg"><X className="w-4 h-4" /></button>
                  </div>
                ) : (
                  <div className="text-sm text-primary">
                    {Array.isArray(value) ? (
                      <div className="flex flex-wrap gap-2">
                        {(value as string[]).map((item, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-elevated border border-default text-secondary">
                            {field.type === 'colorList' && <span className="w-3 h-3 rounded-full border border-white/10" style={{ background: item }} />}
                            {item}
                          </span>
                        ))}
                        {(value as string[]).length === 0 && <span className="text-faint italic text-xs">None</span>}
                      </div>
                    ) : (
                      <span className={!value ? 'text-faint italic' : ''}>{String(value) || 'Not specified'}</span>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          className="flex items-center justify-between pt-4 border-t border-subtle">
          <button onClick={() => { setStep('chat'); navigate('/chat'); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-faint hover:text-primary hover:bg-elevated transition-colors">
            <ChevronLeft className="w-4 h-4" /> Back to Chat
          </button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={handleProceed} disabled={isCreatingPlan}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all ${isCreatingPlan ? 'bg-muted text-faint cursor-wait' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20'}`}>
            {isCreatingPlan ? (<><Sparkles className="w-4 h-4 animate-spin" /> Creating Plan...</>) : (<>Generate Strategy Plan <ChevronRight className="w-4 h-4" /></>)}
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
