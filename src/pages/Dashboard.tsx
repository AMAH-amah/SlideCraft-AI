import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Plus, Folder, Trash2, Copy, Pencil, Check, X, ChevronRight, Clock, Layout, Search, ArrowUpDown } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { Project } from '../store/useAppStore';
import { useToast } from '../components/Toast';

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

function stepLabel(step: Project['currentStep']): { label: string; color: string } {
  const map = {
    chat: { label: 'Requirements', color: 'text-blue-400 bg-blue-400/10 border-blue-400/20' },
    brief: { label: 'Brief Ready', color: 'text-purple-400 bg-purple-400/10 border-purple-400/20' },
    plan: { label: 'Plan Ready', color: 'text-amber-400 bg-amber-400/10 border-amber-400/20' },
    generate: { label: 'Generating', color: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20' },
    preview: { label: 'Complete', color: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' },
  };
  return map[step];
}

export default function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const { projects, createProject, loadProject, deleteProject, duplicateProject, renameProject } = useAppStore();

  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');

  let filtered = (projects || []).filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  if (sortBy === 'name') filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  else filtered = [...filtered].sort((a, b) => b.updatedAt - a.updatedAt);

  const handleCreate = async () => {
    await createProject('Untitled Presentation');
    navigate('/chat');
  };

  const handleOpen = (project: any) => {
    loadProject(project.id);
    const routeMap: Record<string, string> = {
      chat: '/chat', brief: '/brief-review', plan: '/plan-review', generate: '/generate', preview: '/preview',
    };
    navigate(routeMap[project.currentStep] || '/chat');
  };

  const startRename = (p: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(p.id);
    setRenameValue(p.name);
  };

  const commitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (renamingId && renameValue.trim()) {
      renameProject(renamingId, renameValue.trim());
      toast.success('Renamed');
    }
    setRenamingId(null);
  };

  return (
    <div className="h-full overflow-y-auto bg-base">
      <section className="relative pt-14 pb-10 px-6 md:px-8">
        {/* Background glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-[160px]" />
          <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-purple-600/10 rounded-full blur-[160px]" />
        </div>

        <div className="max-w-7xl mx-auto relative z-10">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 mb-8">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium mb-3">
                <Sparkles className="w-3 h-3" /> SlideCraft AI
              </div>
              <h1 className="text-3xl md:text-4xl font-bold text-primary tracking-tight">My Presentations</h1>
              <p className="text-secondary mt-1.5 text-sm">Create, manage, and launch your AI-forged presentations.</p>
            </div>
            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={handleCreate}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-sm transition-all shadow-lg shadow-blue-600/25 shrink-0">
              <Plus className="w-4 h-4" /> New Presentation
            </motion.button>
          </motion.div>

          {/* Search + Sort */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="flex gap-3 mb-8">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search presentations..."
                className="w-full pl-11 pr-4 py-2.5 bg-surface border border-subtle focus:border-blue-500/50 rounded-xl text-sm text-primary placeholder:text-faint outline-none transition-colors" />
            </div>
            <button onClick={() => setSortBy(s => s === 'date' ? 'name' : 'date')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-subtle text-xs text-secondary hover:text-primary transition-colors">
              <ArrowUpDown className="w-3.5 h-3.5" /> {sortBy === 'date' ? 'By Date' : 'By Name'}
            </button>
          </motion.div>

          {/* Grid */}
          {filtered.length === 0 ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-20 text-faint">
              <Folder className="w-14 h-14 mb-4 opacity-20" />
              <p className="text-lg font-medium">No presentations found</p>
              <button onClick={handleCreate} className="mt-4 text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1 transition-colors">
                <Plus className="w-4 h-4" /> Create one
              </button>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {/* New card */}
              <motion.button initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} onClick={handleCreate}
                className="group relative rounded-2xl border-2 border-dashed border-default hover:border-blue-500/40 bg-surface/50 hover:bg-blue-500/5 p-8 flex flex-col items-center justify-center gap-3 text-secondary hover:text-blue-400 transition-all min-h-[200px] cursor-pointer">
                <div className="w-11 h-11 rounded-full bg-elevated group-hover:bg-blue-500/20 flex items-center justify-center transition-colors">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold">New Presentation</span>
              </motion.button>

              {/* Project cards */}
              <AnimatePresence>
                {filtered.map((project, i) => {
                  const { label, color } = stepLabel(project.currentStep) || { label: 'Unknown', color: 'text-slate-400 bg-slate-400/10 border-slate-400/20' };
                  const totalSlides = project.slideCount ?? project.slides?.length ?? 0;
                  let slidesDone = project.slides ? project.slides.filter((s: any) => s.status === 'approved').length : 0;
                  if (project.currentStep === 'preview') slidesDone = totalSlides;
                  const progress = totalSlides > 0 ? (slidesDone / totalSlides) * 100 : 0;

                  return (
                    <motion.div key={project.id} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: i * 0.03 }} whileHover={{ y: -3 }}
                      className="group relative rounded-2xl bg-surface border border-subtle hover:border-default overflow-hidden cursor-pointer transition-colors min-h-[200px] flex flex-col"
                      onClick={() => handleOpen(project as any)}>
                      <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 opacity-50 group-hover:opacity-100 transition-opacity" />

                      <div className="flex-1 p-4">
                        <div className="flex items-start justify-between gap-2 mb-3">
                          {renamingId === project.id ? (
                            <form onSubmit={commitRename} className="flex-1 flex gap-1.5" onClick={e => e.stopPropagation()}>
                              <input autoFocus value={renameValue} onChange={e => setRenameValue(e.target.value)}
                                className="flex-1 bg-elevated border border-default rounded-lg px-2.5 py-1 text-sm text-primary outline-none focus:border-blue-500" />
                              <button type="submit" className="p-1 text-emerald-400"><Check className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => setRenamingId(null)} className="p-1 text-secondary"><X className="w-3.5 h-3.5" /></button>
                            </form>
                          ) : (
                            <h3 className="font-semibold text-primary text-sm leading-tight truncate flex-1 pr-2">{project.name}</h3>
                          )}
                          {renamingId !== project.id && (
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                              <button onClick={e => startRename(project, e)} className="p-1 rounded-md hover:bg-elevated text-secondary hover:text-primary" title="Rename"><Pencil className="w-3 h-3" /></button>
                              <button onClick={e => { e.stopPropagation(); duplicateProject(project.id); toast.info('Duplicated'); }} className="p-1 rounded-md hover:bg-elevated text-secondary hover:text-primary" title="Duplicate"><Copy className="w-3 h-3" /></button>
                              <button onClick={e => { e.stopPropagation(); setConfirmDeleteId(project.id); }} className="p-1 rounded-md hover:bg-red-500/10 text-secondary hover:text-red-400" title="Delete"><Trash2 className="w-3 h-3" /></button>
                            </div>
                          )}
                        </div>

                        <span className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${color}`}>{label}</span>

                        <div className="mt-3 space-y-2">
                          {totalSlides > 0 && (
                            <div>
                              <div className="flex justify-between text-[10px] text-faint mb-1">
                                <span className="flex items-center gap-1"><Layout className="w-2.5 h-2.5" />{slidesDone}/{totalSlides}</span>
                                <span>{Math.round(progress)}%</span>
                              </div>
                              <div className="h-1 bg-muted rounded-full overflow-hidden">
                                <motion.div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500" initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.8 }} />
                              </div>
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-[10px] text-secondary">
                            <Clock className="w-2.5 h-2.5" />{timeAgo(project.updatedAt)}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 py-2.5 border-t border-subtle flex items-center justify-between">
                        <span className="text-[10px] text-secondary">{project.chatHistory?.length > 0 ? `${project.chatHistory.length} messages` : totalSlides > 0 ? `${totalSlides} slides` : 'Not started'}</span>
                        <span className="flex items-center gap-1 text-[10px] text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity font-medium">
                          Open <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>

                      {/* Delete overlay */}
                      <AnimatePresence>
                        {confirmDeleteId === project.id && (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="absolute inset-0 glass-dark flex flex-col items-center justify-center gap-3 p-6"
                            onClick={e => e.stopPropagation()}>
                            <Trash2 className="w-7 h-7 text-red-400" />
                            <p className="text-xs text-primary font-semibold text-center">Delete "{project.name}"?</p>
                            <div className="flex gap-2">
                              <button onClick={() => setConfirmDeleteId(null)} className="px-3 py-1.5 text-xs rounded-lg bg-muted hover:bg-elevated text-primary">Cancel</button>
                              <button onClick={() => { deleteProject(project.id); setConfirmDeleteId(null); toast.info('Project deleted'); }}
                                className="px-3 py-1.5 text-xs rounded-lg bg-red-500 hover:bg-red-400 text-white font-semibold">Delete</button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* Feature strip */}
      <section className="px-6 md:px-8 pb-14 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          {[
            { icon: '🤖', title: 'Multi-Model Pipeline', desc: 'GPT-4o generates, Claude reviews, GPT-4o fixes. Automated quality assurance.' },
            { icon: '⚡', title: 'Live React Preview', desc: 'Every slide is a real React component rendered in real-time with animations.' },
            { icon: '📦', title: 'Export React Project', desc: 'Download a full Vite + Tailwind + Framer Motion project ready to deploy.' },
          ].map((f) => (
            <motion.div key={f.title} whileHover={{ y: -2 }}
              className="p-5 rounded-2xl glass-card hover:border-default transition-colors">
              <div className="text-xl mb-2">{f.icon}</div>
              <h3 className="text-sm font-semibold text-primary mb-1">{f.title}</h3>
              <p className="text-xs text-secondary leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
