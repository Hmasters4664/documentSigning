import axios, { AxiosInstance } from 'axios';
import { API_BASE_URL } from '../config/api';

export interface User {
    id: number;
    email: string;
    full_name: string;
    company?: string;
    is_active: boolean;
    is_verified: boolean;
    created_at: string;
}

export interface RegisterData {
    email: string;
    password: string;
    full_name: string;
    company?: string;
}

export interface LoginData {
    username: string;
    password: string;
}

export interface AuthTokens {
    access_token: string;
    refresh_token: string;
    token_type: string;
}

export interface UpdateUserData {
    full_name?: string;
    company?: string;
}

export interface ChangePasswordData {
    current_password: string;
    new_password: string;
}

const TOKEN_KEY = 'auth_tokens';

// Create a separate axios instance for auth calls (no interceptors)
const authAxios: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
});

class AuthService {
    private tokens: AuthTokens | null = null;
    private isRefreshing = false;

    constructor() {
        this.loadTokens();
        this.setupAxiosInterceptors();
    }

    private loadTokens(): void {
        const stored = localStorage.getItem(TOKEN_KEY);
        if (stored) {
            try {
                this.tokens = JSON.parse(stored);
            } catch {
                this.tokens = null;
            }
        }
    }

    private saveTokens(tokens: AuthTokens): void {
        this.tokens = tokens;
        localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    }

    private clearTokens(): void {
        this.tokens = null;
        localStorage.removeItem(TOKEN_KEY);
    }

    // Public method to clear tokens (for use by AuthContext)
    clearStoredTokens(): void {
        this.clearTokens();
    }

    private setupAxiosInterceptors(): void {
        // Add auth header to all requests
        axios.interceptors.request.use(
            (config) => {
                if (this.tokens?.access_token) {
                    config.headers.Authorization = `Bearer ${this.tokens.access_token}`;
                }
                return config;
            },
            (error) => Promise.reject(error)
        );

        // Handle 401 responses - auto-refresh tokens
        axios.interceptors.response.use(
            (response) => response,
            async (error) => {
                const originalRequest = error.config;

                // Only attempt refresh for 401 errors on non-auth endpoints
                if (error.response?.status === 401 && !originalRequest._retry && !this.isRefreshing) {
                    originalRequest._retry = true;
                    this.isRefreshing = true;

                    try {
                        if (this.tokens?.refresh_token) {
                            const newTokens = await this.refresh(this.tokens.refresh_token);
                            this.saveTokens(newTokens);
                            this.isRefreshing = false;
                            originalRequest.headers.Authorization = `Bearer ${newTokens.access_token}`;
                            return axios(originalRequest);
                        }
                    } catch {
                        this.isRefreshing = false;
                        this.clearTokens();
                        // Only redirect if not already on auth pages
                        if (!window.location.pathname.includes('/login') &&
                            !window.location.pathname.includes('/register')) {
                            window.location.href = '/login';
                        }
                    }
                }

                return Promise.reject(error);
            }
        );
    }

    isAuthenticated(): boolean {
        return !!this.tokens?.access_token;
    }

    getAccessToken(): string | null {
        return this.tokens?.access_token || null;
    }

    async register(data: RegisterData): Promise<User> {
        // Use authAxios for registration to avoid interceptor issues
        const response = await authAxios.post<User>('/auth/register', data);
        return response.data;
    }

    async login(data: LoginData): Promise<AuthTokens> {
        const formData = new FormData();
        formData.append('username', data.username);
        formData.append('password', data.password);

        // Use authAxios for login to avoid interceptor issues
        const response = await authAxios.post<AuthTokens>('/auth/login', formData, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
        });

        this.saveTokens(response.data);
        return response.data;
    }

    async refresh(refreshToken: string): Promise<AuthTokens> {
        // Use authAxios for refresh to avoid interceptor loop
        const response = await authAxios.post<AuthTokens>(
            '/auth/refresh',
            null,
            { params: { refresh_token: refreshToken } }
        );
        return response.data;
    }

    async getMe(): Promise<User> {
        // Use authAxios with manual auth header to avoid interceptor issues
        const response = await authAxios.get<User>('/auth/me', {
            headers: {
                Authorization: `Bearer ${this.tokens?.access_token}`,
            },
        });
        return response.data;
    }

    async updateMe(data: UpdateUserData): Promise<User> {
        const response = await authAxios.put<User>('/auth/me', data, {
            headers: {
                Authorization: `Bearer ${this.tokens?.access_token}`,
            },
        });
        return response.data;
    }

    async changePassword(data: ChangePasswordData): Promise<void> {
        await authAxios.post('/auth/change-password', data, {
            headers: {
                Authorization: `Bearer ${this.tokens?.access_token}`,
            },
        });
    }

    logout(): void {
        this.clearTokens();
        window.location.href = '/login';
    }
}

export const authService = new AuthService();
export default authService;
