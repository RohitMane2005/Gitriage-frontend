import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { Lock, User } from 'lucide-react';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { login } = useAuth();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await authApi.login({ username, password });
            login(res.data);
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.message || 'Invalid credentials');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen px-4">
            <div className="glass-panel p-8 w-full max-w-sm text-center">

                {/* Kiwi glow icon */}
                <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-[#89E900]/10 border border-[#89E900]/20 flex items-center justify-center kiwi-pulse">
                    <Lock className="w-7 h-7 text-[#89E900]" />
                </div>

                <h2 className="text-3xl font-bold mb-2 gradient-text">Welcome Back</h2>
                <p className="text-[#666666] text-sm mb-6">Sign in to your account</p>

                {error && (
                    <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                        {error}
                    </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                    <div className="flex items-center input-dark">
                        <User className="text-[#555555] mr-3 w-4 h-4 flex-shrink-0" />
                        <input
                            type="text"
                            placeholder="Username"
                            className="bg-transparent border-none outline-none w-full text-[#f0f0f0] placeholder-[#555555]"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            required
                        />
                    </div>
                    <div className="flex items-center input-dark">
                        <Lock className="text-[#555555] mr-3 w-4 h-4 flex-shrink-0" />
                        <input
                            type="password"
                            placeholder="Password"
                            className="bg-transparent border-none outline-none w-full text-[#f0f0f0] placeholder-[#555555]"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                        />
                    </div>
                    <button disabled={loading} className="w-full btn-kiwi mt-2">
                        {loading ? 'Signing in...' : 'Sign In'}
                    </button>
                    <p className="mt-4 text-sm text-[#666666]">
                        Don't have an account?{' '}
                        <Link to="/register" className="text-[#89E900] hover:text-[#9dff1a] font-medium transition-colors">
                            Sign Up
                        </Link>
                    </p>
                </form>
            </div>
        </div>
    );
};

export default Login;
