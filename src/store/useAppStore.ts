import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { 
  fetchProjects, 
  fetchProject, 
  createProjectOnServer, 
  saveProjectOnServer,
  deleteProjectOnServer,
  duplicateProjectOnServer
} from '../services/api';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface Slide {
  slideNumber: number;
  slideTitle: string;
  componentName: string;
  code: string;
  notes?: string;
  status: 'pending' | 'generating' | 'reviewing' | 'fixing' | 'approved' | 'failed';
  issues?: string[];
}

export interface PresentationPlan {
  title: string;
  theme: string;
  style: {
    colors: string[];
    font: string;
    animationStyle: string;
  };
  slides: Array<{
    slideNumber: number;
    title: string;
    purpose: string;
    content: string[];
    layout: string;
    visualIdea: string;
  }>;
}

export interface ClientBrief {
  projectTitle: string;
  clientName: string;
  companyName: string;
  topic: string;
  audience: string;
  goal: string;
  slideCount: number;
  tone: string;
  visualStyle: string;
  colors: string[];
  keyPoints: string[];
  requiredSections: string[];
  callToAction: string;
}

export interface ModelConfig {
  briefModel: string;
  planningModel: string;
  slideCodeModel: string;
  reviewModel: string;
  fixerModel: string;
}

// A single saved presentation project
export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  thumbnail?: string;
  chatHistory: Message[];
  clientBrief: ClientBrief | null;
  presentationPlan: PresentationPlan | null;
  slides: Slide[];
  currentStep: 'chat' | 'brief' | 'plan' | 'generate' | 'preview';
}

interface AppState {
  // All saved projects (lightweight for dashboard)
  projects: any[];

  // Currently active full project
  activeProject: Project | null;
  
  // App state
  isLoadingProjects: boolean;

  // Settings (global, not per-project, handled by persist middleware just for settings)
  models: ModelConfig;
  enableReviewFix: boolean;

  // Derived helpers — point to active project data
  currentProjectName: string;
  chatHistory: Message[];
  clientBrief: ClientBrief | null;
  presentationPlan: PresentationPlan | null;
  slides: Slide[];
  isGenerating: boolean;
  currentStep: 'chat' | 'brief' | 'plan' | 'generate' | 'preview';
  generationProgress: number;

  // Sync methods
  loadAllProjects: () => Promise<void>;
  createProject: (name?: string) => Promise<string>;
  loadProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  renameProject: (id: string, name: string) => Promise<void>;
  queueSave: () => void;

  // Active project mutations
  addMessage: (message: Omit<Message, 'id' | 'timestamp'>) => void;
  setClientBrief: (brief: ClientBrief) => void;
  setPresentationPlan: (plan: PresentationPlan) => void;
  updateSlide: (slideNumber: number, updates: Partial<Slide>) => void;
  resetSlides: (count: number) => void;
  setStep: (step: AppState['currentStep']) => void;
  setProjectName: (name: string) => void;
  clearProject: () => void;

  // Settings
  setModels: (models: Partial<ModelConfig>) => void;
  setEnableReviewFix: (enabled: boolean) => void;
}

function newProject(name = 'Untitled Presentation'): Project {
  return {
    id: crypto.randomUUID(),
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    chatHistory: [],
    clientBrief: null,
    presentationPlan: null,
    slides: [],
    currentStep: 'chat',
  };
}

function syncFromProject(project: Project | null) {
  if (!project) {
    return {
      currentProjectName: '',
      chatHistory: [],
      clientBrief: null,
      presentationPlan: null,
      slides: [],
      currentStep: 'chat' as const,
      generationProgress: 0,
      isGenerating: false,
    };
  }
  return {
    currentProjectName: project.name,
    chatHistory: project.chatHistory,
    clientBrief: project.clientBrief,
    presentationPlan: project.presentationPlan,
    slides: project.slides,
    currentStep: project.currentStep,
    generationProgress: 0,
    isGenerating: false,
  };
}

let saveTimer: ReturnType<typeof setTimeout>;

export const useAppStore = create<AppState>()(
  devtools(
    persist(
      (set, get) => ({
        projects: [],
        activeProject: null,
        isLoadingProjects: false,

        models: {
          briefModel: 'google/gemini-3.1-flash-lite',
          planningModel: 'google/gemini-3.1-flash-lite',
          slideCodeModel: 'google/gemini-3.1-flash-lite',
          reviewModel: 'google/gemini-3.1-flash-lite',
          fixerModel: 'google/gemini-3.1-flash-lite',
        },
        enableReviewFix: true,

        ...syncFromProject(null),

        // ── API Sync ────────────────────────────────────────────────────────
        loadAllProjects: async () => {
          set({ isLoadingProjects: true });
          try {
            const projects = await fetchProjects();
            set({ projects, isLoadingProjects: false });
          } catch (e) {
            console.error('Failed to load projects', e);
            set({ isLoadingProjects: false });
          }
        },

        createProject: async (name) => {
          const project = newProject(name);
          set({ activeProject: project, ...syncFromProject(project) });
          try {
            await createProjectOnServer(project);
            await get().loadAllProjects(); // Refresh dashboard
          } catch (e) {
            console.error('Failed to create project on server', e);
          }
          return project.id;
        },

        loadProject: async (id) => {
          try {
            const project = await fetchProject(id);
            set({ activeProject: project, ...syncFromProject(project) });
          } catch (e) {
            console.error('Failed to load project', e);
          }
        },

        deleteProject: async (id) => {
          try {
            await deleteProjectOnServer(id);
            await get().loadAllProjects();
            if (get().activeProject?.id === id) {
              set({ activeProject: null, ...syncFromProject(null) });
            }
          } catch (e) {
            console.error('Failed to delete project', e);
          }
        },

        duplicateProject: async (id) => {
          try {
            await duplicateProjectOnServer(id);
            await get().loadAllProjects();
          } catch (e) {
             console.error('Failed to duplicate project', e);
          }
        },

        renameProject: async (id, name) => {
          // Optimistic local update
          set((state) => ({
            projects: state.projects.map((p) => (p.id === id ? { ...p, name } : p)),
            ...(state.activeProject?.id === id ? { currentProjectName: name } : {}),
            activeProject: state.activeProject?.id === id ? { ...state.activeProject, name } : state.activeProject
          }));
          
          if (get().activeProject?.id === id) {
            get().queueSave();
          } else {
             // If we renamed a project that isn't active, we need to load it, rename it, save it
             try {
                const projToRename = await fetchProject(id);
                projToRename.name = name;
                await saveProjectOnServer(id, projToRename);
                await get().loadAllProjects();
             } catch(e) {}
          }
        },

        queueSave: () => {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(async () => {
            const state = get();
            if (state.activeProject) {
              try {
                await saveProjectOnServer(state.activeProject.id, state.activeProject);
                // Also update the dashboard list quietly
                const idx = state.projects.findIndex(p => p.id === state.activeProject!.id);
                if (idx > -1) {
                  const p = [...state.projects];
                  p[idx] = { ...p[idx], currentStep: state.activeProject.currentStep, name: state.activeProject.name };
                  set({ projects: p });
                }
              } catch (e) {
                console.error("Auto-save failed", e);
              }
            }
          }, 1500); // 1.5s debounce
        },

        // ── Active project mutations ────────────────────────────────────
        addMessage: (msg) => {
          const newMsg = { ...msg, id: crypto.randomUUID(), timestamp: Date.now() };
          set((state) => {
            if (!state.activeProject) return state;
            const chatHistory = [...state.chatHistory, newMsg];
            return {
              chatHistory,
              activeProject: { ...state.activeProject, chatHistory }
            };
          });
          get().queueSave();
        },

        setClientBrief: (brief) => {
          set((state) => {
            if (!state.activeProject) return state;
            return {
              clientBrief: brief,
              activeProject: { ...state.activeProject, clientBrief: brief }
            };
          });
          get().queueSave();
        },

        setPresentationPlan: (plan) => {
          set((state) => {
            if (!state.activeProject) return state;
            return {
              presentationPlan: plan,
              activeProject: { ...state.activeProject, presentationPlan: plan }
            };
          });
          get().queueSave();
        },

        updateSlide: (slideNumber, updates) => {
          set((state) => {
            if (!state.activeProject) return state;
            const slides = state.slides.map((s) =>
              s.slideNumber === slideNumber ? { ...s, ...updates } : s
            );
            return {
              slides,
              activeProject: { ...state.activeProject, slides }
            };
          });
          get().queueSave();
        },

        resetSlides: (count) => {
          const slides: Slide[] = Array.from({ length: count }, (_, i) => ({
            slideNumber: i + 1,
            slideTitle: `Slide ${i + 1}`,
            componentName: `Slide${i + 1}`,
            code: '',
            status: 'pending',
          }));
          set((state) => {
            if (!state.activeProject) return state;
            return {
              slides,
              activeProject: { ...state.activeProject, slides }
            };
          });
          get().queueSave();
        },

        setStep: (step) => {
          set((state) => {
            if (!state.activeProject) return state;
            return {
              currentStep: step,
              activeProject: { ...state.activeProject, currentStep: step }
            };
          });
          get().queueSave();
        },

        setProjectName: (name) => {
          set((state) => {
            if (!state.activeProject) return state;
            return {
              currentProjectName: name,
              activeProject: { ...state.activeProject, name }
            };
          });
          get().queueSave();
        },

        clearProject: () => {
          set((state) => {
            if (!state.activeProject) return state;
            const cleared = {
              chatHistory: [],
              clientBrief: null,
              presentationPlan: null,
              slides: [],
              currentStep: 'chat' as const,
              generationProgress: 0,
            };
            return {
              ...cleared,
              activeProject: { ...state.activeProject, ...cleared }
            };
          });
          get().queueSave();
        },

        // ── Settings ──────────────────────────────────────────────────
        setModels: (models) => set((state) => ({ models: { ...state.models, ...models } })),
        setEnableReviewFix: (enabled) => set(() => ({ enableReviewFix: enabled })),
      }),
      { 
        name: 'pitchforge-settings', 
        partialize: (state) => ({ models: state.models, enableReviewFix: state.enableReviewFix }) 
      }
    ),
    { name: 'PitchForgeAppStore' }
  )
);
