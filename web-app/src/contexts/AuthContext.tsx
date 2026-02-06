import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import authService, { User, LoginData, RegisterData } from '../services/authService';

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    login: (data: LoginData) => Promise<void>;
    register: (data: RegisterData) => Promise<void>;
    logout: () => void;
    refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Check if user is already authenticated
        const initAuth = async () => {
            if (authService.isAuthenticated()) {
                try {
                    const userData = await authService.getMe();
                    setUser(userData);
                } catch {
                    // Token might be expired or invalid, clear tokens
                    authService.clearStoredTokens();
                    setUser(null);
                }
            }
            setIsLoading(false);
        };

        initAuth();
    }, []);

    const login = async (data: LoginData) => {
        const tokens = await authService.login(data);
        if (tokens?.access_token) {
            const userData = await authService.getMe();
            setUser(userData);
        }
    };

    const register = async (data: RegisterData) => {
        await authService.register(data);
        // After registration, login automatically
        await authService.login({ username: data.email, password: data.password });
        const userData = await authService.getMe();
        setUser(userData);
    };

    const logout = () => {
        setUser(null);
        authService.logout();
    };

    const refreshUser = async () => {
        if (authService.isAuthenticated()) {
            const userData = await authService.getMe();
            setUser(userData);
        }
    };

    const value = {
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        refreshUser,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
