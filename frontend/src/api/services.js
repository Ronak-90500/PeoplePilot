import api from './client';

const d = (p) => p.then((r) => r.data);

export const authApi = {
  login: (body) => d(api.post('/auth/login', body)),
  register: (body) => d(api.post('/auth/register', body)),
  me: () => d(api.get('/auth/me')),
  updateMe: (body) => d(api.put('/auth/me', body)),
  changePassword: (body) => d(api.put('/auth/password', body)),
};

export const employeeApi = {
  list: (params) => d(api.get('/employees', { params })),
  create: (body) => d(api.post('/employees', body)),
  update: (id, body) => d(api.put(`/employees/${id}`, body)),
  remove: (id, permanent = false) => d(api.delete(`/employees/${id}`, { params: permanent ? { permanent: true } : {} })),
};

export const leaveApi = {
  types: () => d(api.get('/leaves/types')),
  mine: () => d(api.get('/leaves/my')),
  create: (body) => d(api.post('/leaves', body)),
  list: (params) => d(api.get('/leaves', { params })),
  setStatus: (id, body) => d(api.patch(`/leaves/${id}/status`, body)),
  cancel: (id) => d(api.delete(`/leaves/${id}`)),
  rejectionReasons: (leaveType) => d(api.get('/leaves/rejection-reasons', { params: { leaveType } })),
};

export const draftApi = {
  create: (body) => d(api.post('/ai/draft', body)),
};

export const policyApi = {
  list: () => d(api.get('/policies')),
  upload: (form, onUploadProgress) => d(api.post('/policies/upload', form, { onUploadProgress })),
  remove: (id) => d(api.delete(`/policies/${id}`)),
  reprocess: (id) => d(api.post(`/policies/${id}/reprocess`)),
  chunks: (id) => d(api.get(`/policies/${id}/chunks`)),
  file: (id) => api.get(`/policies/${id}/file`, { responseType: 'blob' }).then((r) => r.data),
};

export const chatApi = {
  ask: (message) => d(api.post('/chat', { message })),
  history: () => d(api.get('/chat/history')),
  clear: () => d(api.delete('/chat/history')),
  status: () => d(api.get('/chat/status')),
};

export const dashboardApi = {
  hr: () => d(api.get('/dashboard/hr')),
  employee: () => d(api.get('/dashboard/employee')),
};
