import axios from 'axios';

const API_BASE_URL = '/api/auth';

export const register = async (email: string, password: string) => {
  const response = await axios.post(`${API_BASE_URL}/register`, { email, password });
  return response.data;
};

export const login = async (email: string, password: string) => {
  const response = await axios.post(`${API_BASE_URL}/login`, { email, password });
  return response.data;
};

export const verifyEmail = async (email: string, code: string) => {
  const response = await axios.post(`${API_BASE_URL}/verify-email`, { email, code });
  return response.data;
};

export const resendCode = async (email: string) => {
  const response = await axios.post(`${API_BASE_URL}/resend-code`, { email });
  return response.data;
};

export const forgotPassword = async (email: string) => {
  const response = await axios.post(`${API_BASE_URL}/forgot-password`, { email });
  return response.data;
};

export const resetPassword = async (email: string, code: string, newPassword: string) => {
  const response = await axios.post(`${API_BASE_URL}/reset-password`, { email, code, newPassword });
  return response.data;
};

export const getMe = async () => {
  const response = await axios.get(`${API_BASE_URL}/me`);
  return response.data;
};