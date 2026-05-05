import axios from 'axios';

// L-3 fix: configurable via VITE_API_BASE env var for production deployments
const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080';

const api = axios.create({
    baseURL: API_BASE,
    headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request automatically
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Redirect to login on 401/403 (but NOT for auth endpoints — those show their own errors)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        const isAuthEndpoint = error.config?.url?.includes('/api/auth/');
        if (
            !isAuthEndpoint &&
            error.response &&
            (error.response.status === 401 || error.response.status === 403)
        ) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

// ── Auth ──────────────────────────────────────────────────────────
export const authApi = {
    login: (data) => api.post('/api/auth/login', data),
    register: (data) => api.post('/api/auth/register', data),
};

// ── Issues ────────────────────────────────────────────────────────
export const issueApi = {
    getAll: () => api.get('/api/issues'),
    getPrioritized: () => api.get('/api/issues/prioritized'),
    sync: (owner, repo) => api.post('/api/issues/sync', { owner, repo }),
};

// ── Analytics ─────────────────────────────────────────────────────
export const analyticsApi = {
    getSummary: () => api.get('/api/analytics/summary'),
};

export default api;
