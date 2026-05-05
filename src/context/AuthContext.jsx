import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

/**
 * Decodes a JWT payload and returns the parsed JSON.
 * Returns null if the token is malformed.
 */
function decodeJwtPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        const payload = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
        return JSON.parse(payload);
    } catch {
        return null;
    }
}

/**
 * Returns true if the JWT is expired (or unparseable).
 */
function isTokenExpired(token) {
    const payload = decodeJwtPayload(token);
    if (!payload || !payload.exp) return true;
    // exp is in seconds, Date.now() is milliseconds
    return Date.now() >= payload.exp * 1000;
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);

    // Restore session from localStorage on mount — but only if token is still valid
    useEffect(() => {
        const savedToken = localStorage.getItem('token');
        const savedUser = localStorage.getItem('user');
        if (savedToken && savedUser) {
            if (isTokenExpired(savedToken)) {
                // Token expired — clean up stale session
                localStorage.removeItem('token');
                localStorage.removeItem('user');
            } else {
                setToken(savedToken);
                setUser(JSON.parse(savedUser));
            }
        }
        setLoading(false);
    }, []);

    const login = (authResponse) => {
        const { token: jwt, username, role } = authResponse;
        localStorage.setItem('token', jwt);
        localStorage.setItem('user', JSON.stringify({ username, role }));
        setToken(jwt);
        setUser({ username, role });
    };

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setToken(null);
        setUser(null);
    };

    const isAuthenticated = !!token;

    return (
        <AuthContext.Provider value={{ user, token, loading, isAuthenticated, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
    return ctx;
};
