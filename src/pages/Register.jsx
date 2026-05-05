import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { User, Lock, Mail, UserPlus } from 'lucide-react';

const Register = () => {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const { login } = useAuth();

    const extractErrorMessage = (err) => {
        const data = err.response?.data;
        if (!data) return 'Registration failed. Please try again.';
        if (data.message) return data.message;
        if (data.errors && typeof data.errors === 'object') {
            return Object.values(data.errors).join('. ');
        }
        return 'Registration failed. Please try again.';
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await authApi.register({ username, email, password });
            login(res.data);
            navigate('/');
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen px-4">
            <div className="glass-panel p-8 w-full max-w-sm text-center">

                {/* Kiwi glow icon */}
                <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-[#89E900]/10 border border-[#89E900]/20 flex items-center justify-center kiwi-pulse">
                    <UserPlus className="w-7 h-7 text-[#89E900]" />
                </div>

                <h2 className="text-3xl font-bold mb-2 gradient-text">Create Account</h2>
                <p className="text-[#666666] text-sm mb-6">Join the AI Issue Prioritizer</p>

                {error && (
                    <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                        {error}
                    </div>
                )}

                <form onSubmit={handleRegister} className="space-y-4">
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
                        <Mail className="text-[#555555] mr-3 w-4 h-4 flex-shrink-0" />
                        <input
                            type="email"
                            placeholder="Email"
                            className="bg-transparent border-none outline-none w-full text-[#f0f0f0] placeholder-[#555555]"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <div className="flex items-center input-dark">
                        <Lock className="text-[#555555] mr-3 w-4 h-4 flex-shrink-0" />
                        <input
                            type="password"
                            placeholder="Password (min 8 chars)"
                            className="bg-transparent border-none outline-none w-full text-[#f0f0f0] placeholder-[#555555]"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            minLength={8}
                            required
                        />
                    </div>
                    <button disabled={loading} className="w-full btn-kiwi mt-2">
                        {loading ? 'Creating account...' : 'Sign Up'}
                    </button>
                    <p className="mt-4 text-sm text-[#666666]">
                        Already have an account?{' '}
                        <Link to="/login" className="text-[#89E900] hover:text-[#9dff1a] font-medium transition-colors">
                            Sign In
                        </Link>
                    </p>
                </form>
            </div>
        </div>
    );
};

export default Register;
