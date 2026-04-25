const API_BASE = '/api';

const getHeaders = () => {
  const token = localStorage.getItem('vc_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

const handleResponse = async (res) => {
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
};

// Auth
export const authAPI = {
  register: (name, email, password) =>
    fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    }).then(handleResponse),

  login: (email, password) =>
    fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    }).then(handleResponse),

  getProfile: () =>
    fetch(`${API_BASE}/auth/profile`, { headers: getHeaders() }).then(handleResponse)
};

// Meetings
export const meetingAPI = {
  create: (title) =>
    fetch(`${API_BASE}/meetings/create`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ title })
    }).then(handleResponse),

  get: (roomId) =>
    fetch(`${API_BASE}/meetings/${roomId}`, { headers: getHeaders() }).then(handleResponse),

  end: (roomId) =>
    fetch(`${API_BASE}/meetings/${roomId}/end`, {
      method: 'PUT',
      headers: getHeaders()
    }).then(handleResponse),

  history: () =>
    fetch(`${API_BASE}/meetings/history`, { headers: getHeaders() }).then(handleResponse),

  getChatHistory: (roomId) =>
    fetch(`${API_BASE}/meetings/${roomId}/chat`, { headers: getHeaders() }).then(handleResponse)
};
