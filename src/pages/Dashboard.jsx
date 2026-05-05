import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { issueApi, analyticsApi } from '../services/api';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  Globe, RefreshCw, AlertCircle, CheckCircle, LogOut, AlertTriangle, Copy, Zap
} from 'lucide-react';

// ─── Priority config (Night + Kiwi edition) ─────────────────────────────────

const PRIORITY_CONFIG = {
  CRITICAL: {
    badge: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-500/15 text-red-400 border border-red-500/20',
    icon: <AlertCircle className="w-3 h-3 flex-shrink-0" />,
    bar: '#ef4444',
  },
  HIGH: {
    badge: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-orange-500/15 text-orange-400 border border-orange-500/20',
    icon: <AlertTriangle className="w-3 h-3 flex-shrink-0" />,
    bar: '#f97316',
  },
  MEDIUM: {
    badge: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-yellow-500/15 text-yellow-400 border border-yellow-500/20',
    icon: <AlertTriangle className="w-3 h-3 flex-shrink-0" />,
    bar: '#eab308',
  },
  LOW: {
    badge: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#89E900]/10 text-[#89E900] border border-[#89E900]/20',
    icon: <CheckCircle className="w-3 h-3 flex-shrink-0" />,
    bar: '#89E900',
  },
};

const getPriorityConfig = (priority) =>
  PRIORITY_CONFIG[priority] ?? PRIORITY_CONFIG.LOW;

// ─── Subcomponents ──────────────────────────────────────────────────────────

const PriorityBadge = ({ priority }) => {
  const { badge, icon } = getPriorityConfig(priority);
  return (
    <span className={badge}>
      {icon}
      {priority}
    </span>
  );
};

const ConfidencePill = ({ score }) => {
  if (score == null) return null;
  const pct = Math.round(score * 100);
  const color = pct >= 80 ? 'text-[#89E900]' : pct >= 60 ? 'text-yellow-400' : 'text-[#666666]';
  return (
    <span className={`text-xs ${color}`}>
      {pct}% confidence
    </span>
  );
};

const IssueCard = ({ issue }) => {
  return (
    <div className="p-4 border-b border-[#333333]/50 last:border-0 hover:bg-[#89E900]/[0.03] transition-colors group">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-medium text-[#f0f0f0] truncate group-hover:text-[#89E900] transition-colors">
            {issue.title}
          </h3>
          {issue.description && (
            <p className="text-xs text-[#666666] mt-0.5 line-clamp-2">{issue.description}</p>
          )}
        </div>
        {issue.githubIssueId && (
          <span className="text-xs text-[#555555] flex-shrink-0 font-mono">#{issue.githubIssueId}</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-2.5">
        <PriorityBadge priority={issue.priority} />

        {issue.predictedPriority && issue.predictedPriority !== issue.priority && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs bg-[#89E900]/8 text-[#89E900]/70 border border-[#89E900]/10">
            <Zap className="w-3 h-3" />
            ML: {issue.predictedPriority}
          </span>
        )}

        <ConfidencePill score={issue.confidenceScore} />

        {issue.isDuplicate && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs bg-purple-500/10 text-purple-400 border border-purple-500/15">
            <Copy className="w-3 h-3 flex-shrink-0" />
            Duplicate
            {issue.duplicateOf && (
              <span className="opacity-70"> of "{issue.duplicateOf}"</span>
            )}
            {issue.similarityScore != null && (
              <span className="opacity-60 ml-1">({Math.round(issue.similarityScore * 100)}%)</span>
            )}
          </span>
        )}
      </div>
    </div>
  );
};

// ─── Stat Card ──────────────────────────────────────────────────────────────

const StatCard = ({ label, value, accent = false }) => (
  <div className="glass-panel p-5 text-center">
    <span className="text-[#666666] text-xs font-medium uppercase tracking-wider block mb-2">{label}</span>
    <div className={`text-3xl font-bold ${accent ? 'text-[#89E900]' : 'text-[#f0f0f0]'}`}>
      {value}
    </div>
  </div>
);

// ─── Main Dashboard ─────────────────────────────────────────────────────────

const Dashboard = () => {
  const [issues, setIssues] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncSuccess, setSyncSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [repo, setRepo] = useState('facebook/react');
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const stompClientRef = useRef(null);

  const fetchData = useCallback(async () => {
    try {
      const [issueRes, statsRes] = await Promise.all([
        issueApi.getPrioritized(),
        analyticsApi.getSummary(),
      ]);
      setIssues(issueRes.data);
      setAnalytics(statsRes.data);
      setAnalyticsError('');
    } catch (error) {
      console.error('Error fetching data', error);
      if (!analytics) {
        setAnalyticsError('Failed to load analytics. Is the backend running?');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // ── WebSocket connection for real-time sync status ──
  useEffect(() => {
    fetchData();

    const wsBase = import.meta.env.VITE_API_BASE || 'http://localhost:8080';
    const savedToken = localStorage.getItem('token');

    const client = new Client({
      webSocketFactory: () => new SockJS(`${wsBase}/ws-issues`),
      reconnectDelay: 5000,
      connectHeaders: savedToken ? { Authorization: `Bearer ${savedToken}` } : {},
      onConnect: () => {
        client.subscribe('/topic/sync-status', (message) => {
          try {
            const data = JSON.parse(message.body);
            if (data.status === 'COMPLETE') {
              setSyncing(false);
              const newCount = data.synced || 0;
              const existingCount = data.existing || 0;
              let msg;
              if (newCount === 0 && existingCount === 0) {
                msg = `No open issues found in ${data.owner}/${data.repo}`;
              } else if (newCount === 0) {
                msg = `${data.owner}/${data.repo} is already up to date (${existingCount} issue${existingCount !== 1 ? 's' : ''})`;
              } else {
                msg = `Synced ${newCount} new issue${newCount !== 1 ? 's' : ''} from ${data.owner}/${data.repo}`;
                if (existingCount > 0) {
                  msg += ` (${existingCount} already up to date)`;
                }
              }
              setSyncSuccess(msg);
              setSyncError('');
              fetchData();
            } else if (data.status === 'FAILED') {
              setSyncing(false);
              setSyncError(`Sync failed: ${data.error || 'Unknown error'}`);
              setSyncSuccess('');
            }
          } catch (e) {
            console.error('Error parsing sync status', e);
          }
        });
      },
      onStompError: (frame) => {
        console.error('STOMP error', frame);
      },
    });

    client.activate();
    stompClientRef.current = client;

    return () => {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate();
      }
    };
  }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncError('');
    setSyncSuccess('');
    try {
      const [owner, name] = repo.split('/');
      if (!owner || !name) {
        setSyncError('Enter a valid repo in "owner/repo" format.');
        setSyncing(false);
        return;
      }
      await issueApi.sync(owner, name);
      setTimeout(() => {
        setSyncing((prev) => {
          if (prev) {
            fetchData();
            return false;
          }
          return prev;
        });
      }, 30000);
    } catch (error) {
      setSyncError(
        error.response?.data?.message ||
        'Sync failed. Make sure the backend is running.'
      );
      setSyncing(false);
    }
  };

  const handleLogout = () => { logout(); navigate('/login'); };

  // Chart data
  const chartData = analytics
    ? [
        { name: 'Critical', count: analytics.criticalCount, color: PRIORITY_CONFIG.CRITICAL.bar },
        { name: 'High',     count: analytics.highCount,     color: PRIORITY_CONFIG.HIGH.bar },
        { name: 'Medium',   count: analytics.mediumCount,   color: PRIORITY_CONFIG.MEDIUM.bar },
        { name: 'Low',      count: analytics.lowCount,      color: PRIORITY_CONFIG.LOW.bar },
      ]
    : [];

  // Custom tooltip
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="glass-panel px-3 py-2 text-xs">
          <p className="text-[#f0f0f0] font-medium">{label}</p>
          <p className="text-[#89E900]">{payload[0].value} issues</p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">

      {/* HEADER */}
      <header className="glass-panel p-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold gradient-text flex items-center">
              <Globe className="mr-3 w-9 h-9 text-[#89E900]" />
              AI Issue Prioritizer
            </h1>
            <p className="text-[#666666] mt-1.5 text-sm">
              Intelligent issue classification & duplicate detection
            </p>
          </div>

          <div className="flex flex-wrap gap-3 items-center">
            <input
              className="input-dark w-56 text-sm"
              value={repo}
              onChange={e => setRepo(e.target.value)}
              placeholder="owner/repo"
            />
            <button
              onClick={handleSync}
              disabled={syncing}
              className="btn-kiwi flex items-center text-sm"
            >
              <RefreshCw className={`mr-2 w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Issues'}
            </button>
            <div className="flex items-center gap-3 pl-4 border-l border-[#333333]">
              <span className="text-sm text-[#999999]">{user?.username}</span>
              <button onClick={handleLogout} title="Log out">
                <LogOut className="w-5 h-5 text-[#666666] hover:text-[#89E900] transition-colors" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Sync error */}
      {syncError && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/8 border border-red-500/15 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {syncError}
        </div>
      )}

      {/* Sync success */}
      {syncSuccess && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-[#89E900]/8 border border-[#89E900]/15 text-[#89E900] text-sm">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          {syncSuccess}
        </div>
      )}

      {/* ANALYTICS */}
      {analyticsError ? (
        <div className="glass-panel p-8 text-center">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" />
          <p className="text-[#666666] text-sm">{analyticsError}</p>
          <button
            onClick={fetchData}
            className="mt-3 text-[#89E900] hover:text-[#9dff1a] text-sm font-medium transition-colors"
          >
            Retry
          </button>
        </div>
      ) : analytics ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <StatCard label="Total Issues" value={analytics.totalIssues} accent />

          <div className="md:col-span-4 glass-panel p-5 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#666666', fontSize: 12 }}
                  axisLine={{ stroke: '#333333' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#666666', fontSize: 12 }}
                  axisLine={{ stroke: '#333333' }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(137, 233, 0, 0.04)' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      {/* ISSUES LIST */}
      <div className="glass-panel overflow-hidden">
        <div className="p-4 border-b border-[#333333]/50 flex items-center justify-between">
          <h2 className="font-semibold text-[#f0f0f0] flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#89E900]" />
            Issues
            {issues.length > 0 && (
              <span className="ml-1 text-sm text-[#555555] font-normal">({issues.length})</span>
            )}
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center p-12">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#89E900]" />
          </div>
        ) : issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#89E900]/8 border border-[#89E900]/10 flex items-center justify-center mb-4">
              <RefreshCw className="w-7 h-7 text-[#444444]" />
            </div>
            <p className="text-[#888888] font-medium">No issues yet</p>
            <p className="text-[#555555] text-sm mt-1">
              Enter a GitHub repo above and click <strong className="text-[#89E900]">Sync Issues</strong> to get started.
            </p>
          </div>
        ) : (
          issues.map(issue => <IssueCard key={issue.id} issue={issue} />)
        )}
      </div>

    </div>
  );
};

export default Dashboard;
