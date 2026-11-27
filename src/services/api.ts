import axios from 'axios';
import { useAuthStore } from '../store/useAuthStore';

const API_BASE_URL = '/api';

// Interceptor to attach JWT token to all requests
axios.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});


export const callLLM = async (model: string, messages: any[]) => {
  const response = await axios.post(`${API_BASE_URL}/llm`, { model, messages });
  return response.data;
};

export const extractBrief = async (model: string, chatHistory: string) => {
  const response = await axios.post(`${API_BASE_URL}/client-brief`, { model, chatHistory });
  return response.data;
};

export const createPlan = async (model: string, brief: any) => {
  const response = await axios.post(`${API_BASE_URL}/presentation-plan`, { model, brief });
  return response.data;
};

export const generateSlide = async (model: string, plan: any, slideNumber: number, previousSlidesSummary: string, previousSlideCode?: string | null, signal?: AbortSignal) => {
  const response = await axios.post(`${API_BASE_URL}/generate-slide`, { model, plan, slideNumber, previousSlidesSummary, previousSlideCode }, { signal });
  return response.data;
};

export const reviewSlide = async (model: string, code: string, slideRequirements: any, signal?: AbortSignal) => {
  const response = await axios.post(`${API_BASE_URL}/review-slide`, { model, code, slideRequirements }, { signal });
  return response.data;
};

export const fixSlide = async (model: string, code: string, issues: string[], suggestions: string[], signal?: AbortSignal) => {
  const response = await axios.post(`${API_BASE_URL}/fix-slide`, { model, code, issues, suggestions }, { signal });
  return response.data;
};

// ── Project API ─────────────────────────────────────────────────────────────

export const fetchProjects = async () => {
  const response = await axios.get(`${API_BASE_URL}/projects`);
  return response.data;
};

export const fetchProject = async (id: string) => {
  const response = await axios.get(`${API_BASE_URL}/projects/${id}`);
  return response.data;
};

export const createProjectOnServer = async (project: any) => {
  const response = await axios.post(`${API_BASE_URL}/projects`, project);
  return response.data;
};

export const saveProjectOnServer = async (id: string, project: any) => {
  const response = await axios.put(`${API_BASE_URL}/projects/${id}`, project);
  return response.data;
};

export const deleteProjectOnServer = async (id: string) => {
  const response = await axios.delete(`${API_BASE_URL}/projects/${id}`);
  return response.data;
};

export const duplicateProjectOnServer = async (id: string) => {
  const response = await axios.post(`${API_BASE_URL}/projects/${id}/duplicate`);
  return response.data;
};
