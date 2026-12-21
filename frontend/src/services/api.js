import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('clinic_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      window.location.pathname.startsWith('/admin') &&
      window.location.pathname !== '/admin/login'
    ) {
      localStorage.removeItem('clinic_admin_token');
      window.location.href = '/admin/login';
    }
    return Promise.reject(error);
  }
);

export const settingsApi = {
  getPublic: () => api.get('/settings').then((r) => r.data),
  updateAdmin: (payload) => api.put('/admin/settings', payload).then((r) => r.data),
};

export const appointmentApi = {
  getAvailability: (date) =>
    api.get('/appointments/availability', { params: { date } }).then((r) => r.data),
  book: (payload) => api.post('/appointments/book', payload).then((r) => r.data),
  check: (mobile, date) =>
    api.get('/appointments/check', { params: { mobile, date } }).then((r) => r.data),
  getById: (id) => api.get(`/appointments/${id}`).then((r) => r.data),
  verifyTracking: (bookingReference, mobile) =>
    api
      .get('/appointments/track', { params: { bookingReference, mobile } })
      .then((r) => r.data),
  markNotificationsRead: (payload) =>
    api.patch('/appointments/track/notifications/read', payload).then((r) => r.data),
};

export const queueApi = {
  getLive: (session) => api.get('/queue/live', { params: { session } }).then((r) => r.data),
  getByDate: (date, session) =>
    api.get(`/queue/${date}`, { params: { session } }).then((r) => r.data),
  getMyPosition: (params) => api.get('/queue/my-position', { params }).then((r) => r.data),
};

export const adminApi = {
  login: (payload) => api.post('/admin/login', payload).then((r) => r.data),
  getProfile: () => api.get('/admin/profile').then((r) => r.data),
  changePassword: (payload) => api.put('/admin/change-password', payload).then((r) => r.data),
  getDashboard: () => api.get('/admin/dashboard').then((r) => r.data),
  getAppointments: (params) => api.get('/admin/appointments', { params }).then((r) => r.data),
  createManualBooking: (payload) =>
    api.post('/admin/appointments/manual', payload).then((r) => r.data),
  updateDetails: (id, payload) =>
    api.patch(`/admin/appointments/${id}`, payload).then((r) => r.data),
  updateStatus: (id, payload) =>
    api.patch(`/admin/appointments/${id}/status`, payload).then((r) => r.data),
  getReports: (params) => api.get('/admin/reports', { params }).then((r) => r.data),
  downloadReportsCsv: (params) =>
    api.get('/admin/reports', { params: { ...params, format: 'csv' }, responseType: 'blob' }),
};

export default api;
