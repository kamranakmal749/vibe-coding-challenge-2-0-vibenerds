'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ReadyPlayer,
  exportScoutRadarPdf,
  getPlayerStarInfo,
  getCoachDisplayName,
} from './scoutPdf';

function getPlayerInitials(name?: string): string {
  if (!name) return 'P';
  const parts = name.trim().split(/\s+/);
  return parts.length > 1
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

interface ScoutTrialSquad {
  _id: string;
  name: string;
  sport: string;
  dateKey: string;
  isShort: boolean;
  locked: boolean;
  selectedPlayers: Array<{
    player: string;
    playerId?: string;
    name: string;
    sport: string;
    averageScore: number | null;
    attendanceRate: number;
    matchesPlayed: number;
    rank: number;
  }>;
}

export default function ScoutRadarPage() {
  const [players, setPlayers] = useState<ReadyPlayer[]>([]);
  const [trialSquads, setTrialSquads] = useState<ScoutTrialSquad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [selectedSport, setSelectedSport] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const fetchReadyPlayers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem('token');
      if (!token) {
        window.location.href = '/';
        return;
      }

      const [res, squadsRes] = await Promise.all([
        fetch('/api/scout/ready', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/trial-squads', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (res.status === 401 || squadsRes.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/';
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 403 && data?.mustChangePassword) {
          setMustChangePassword(true);
          return;
        }
        throw new Error((data && data.error) || `Server returned ${res.status}`);
      }

      const data = await res.json();
      setPlayers(Array.isArray(data) ? data : []);

      if (squadsRes.ok) {
        const squadsData = await squadsRes.json().catch(() => []);
        setTrialSquads(Array.isArray(squadsData) ? squadsData : []);
      }
    } catch (err: any) {
      setError(err.message || 'Cannot fetch scout evaluations. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (_) {}

    fetchReadyPlayers();
  }, [fetchReadyPlayers]);

  function handleLogout() {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch (_) {}
    window.location.href = '/';
  }

  // Filter sports
  const sports = ['all', ...Array.from(new Set(players.map(p => p.sport).filter(Boolean)))];

  const filteredPlayers = players.filter(p => {
    const matchesSport = selectedSport === 'all' || p.sport.toLowerCase() === selectedSport.toLowerCase();
    const matchesSearch = !searchQuery.trim() || p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSport && matchesSearch;
  });

  const handleExportPdf = async () => {
    if (filteredPlayers.length === 0) {
      setExportNotice({
        type: 'error',
        text: 'Nothing to export: no athletes match the current criteria.',
      });
      return;
    }

    try {
      setExporting(true);
      setExportNotice(null);
      const res = await exportScoutRadarPdf(players, selectedSport, searchQuery);
      if (!res.success) {
        setExportNotice({
          type: 'error',
          text: res.error || 'Failed to generate PDF.',
        });
      } else {
        setExportNotice({
          type: 'success',
          text: `Downloaded ${res.filename} (${res.rowCount} trial-eligible athletes).`,
        });
        setTimeout(() => setExportNotice(null), 5000);
      }
    } catch (err: any) {
      setExportNotice({
        type: 'error',
        text: err.message || 'Error creating PDF document.',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="scout-page">
      {/* Background ambient lighting */}
      <div className="scout-bg-glow-container">
        <div className="scout-bg-glow-top" />
        <div className="scout-bg-glow-bottom" />
      </div>

      {/* Top Navigation */}
      <header className="scout-navbar">
        <div className="scout-nav-left">
          <a href="/app/scout" className="scout-nav-logo">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 200 200"
              width="40"
              height="40"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="scoutLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <rect width="200" height="200" rx="44" fill="#0b1329" />
              <path
                d="M48 148 L48 58 L72 102 L96 58 L96 148"
                stroke="url(#scoutLogoGrad)"
                strokeWidth="15"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path
                d="M112 58 L138 58 C152 58 162 68 162 82 C162 96 152 106 138 106 Z M112 106 L140 106 C154 106 164 116 164 130 C164 144 154 148 140 148 L112 148 Z"
                stroke="url(#scoutLogoGrad)"
                strokeWidth="14"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </a>
          <div className="scout-nav-title-group">
            <span className="scout-nav-title">Maidan Desk</span>
            <span className="scout-nav-subtitle">Scouting Radar</span>
          </div>
        </div>

        <div className="scout-nav-actions">
          <button type="button" onClick={handleLogout} className="scout-logout-btn">
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="scout-container">
        {mustChangePassword && (
          <div className="scout-card" style={{ padding: '24px', marginBottom: '24px' }}>
            <h2 className="scout-heading" style={{ fontSize: '1.25rem', marginBottom: '8px' }}>
              Password Change Required
            </h2>
            <p className="scout-description" style={{ marginBottom: '16px' }}>
              You must set a new password before accessing the Scout portal.
            </p>
            {pwError && (
              <div className="scout-error-banner" style={{ marginBottom: '12px' }}>
                {pwError}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwError(null);
                if (!newPassword || newPassword.trim().length < 6) {
                  setPwError('New password must be at least 6 characters.');
                  return;
                }
                setPwSaving(true);
                try {
                  const token = localStorage.getItem('token');
                  const r = await fetch('/api/auth/change-password', {
                    method: 'PATCH',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ newPassword: newPassword.trim() }),
                  });
                  const d = await r.json().catch(() => null);
                  if (!r.ok) throw new Error(d?.error || 'Failed to update password');
                  localStorage.setItem('token', d.token);
                  localStorage.setItem('user', JSON.stringify(d.user));
                  setMustChangePassword(false);
                  setNewPassword('');
                  fetchReadyPlayers();
                } catch (err: any) {
                  setPwError(err.message || 'Failed to update password');
                } finally {
                  setPwSaving(false);
                }
              }}
              style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}
            >
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                style={{
                  background: 'rgba(30, 41, 59, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                  padding: '8px 12px',
                  fontSize: '0.875rem',
                  minWidth: '240px',
                }}
                required
              />
              <button type="submit" disabled={pwSaving} className="scout-export-btn">
                {pwSaving ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        )}
        {/* Page Header */}
        <div className="scout-header-row">
          <div>
            <h1 className="scout-heading">Advanced Scouting Radar</h1>
            <p className="scout-description">
              Trial-ready academy athletes evaluated for professional talent identification &amp; trials
            </p>
          </div>

          <div className="scout-header-badges">
            <span className="scout-criteria-badge">
              <span>Threshold: &ge;75% Att. &amp; &ge;2 Matches</span>
            </span>
            <button
              type="button"
              onClick={handleExportPdf}
              className="scout-export-btn"
              disabled={loading || exporting || filteredPlayers.length === 0}
              title={
                filteredPlayers.length === 0
                  ? 'Nothing to export'
                  : 'Export current scouting radar list to PDF'
              }
            >
              <span>{exporting ? 'Exporting...' : '📄 Export PDF'}</span>
            </button>
            <button
              type="button"
              onClick={fetchReadyPlayers}
              className="scout-refresh-btn"
              disabled={loading}
              title="Refresh evaluations from database"
            >
              <span>{loading ? 'Refreshing...' : '↻ Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Export Notice / Status Banner */}
        {exportNotice && (
          <div className={`scout-notice-banner ${exportNotice.type}`}>
            <div>
              <strong>{exportNotice.type === 'error' ? 'Export Error: ' : 'Export Complete: '}</strong>
              {exportNotice.text}
            </div>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.9rem',
              }}
            >
              &times;
            </button>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="scout-error-banner">
            <div>
              <strong>Evaluation Error:</strong> {error}
            </div>
            <button type="button" onClick={fetchReadyPlayers} className="scout-retry-btn">
              Retry
            </button>
          </div>
        )}

        {/* Main Card */}
        <div className="scout-card">
          {loading ? (
            <div className="scout-loading-state">
              <div className="scout-spinner" />
              <span className="scout-state-text">Loading scout evaluations from database...</span>
            </div>
          ) : players.length === 0 ? (
            <div className="scout-empty-state">
              <p className="scout-state-text">
                No players currently meet the Ready criteria (&ge;75% attendance and &ge;2 matches played).
              </p>
            </div>
          ) : (
            <>
              {/* Optional Filter Bar */}
              <div
                style={{
                  padding: '16px 20px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94A3B8', fontWeight: 600 }}>Sport:</span>
                  <select
                    value={selectedSport}
                    onChange={e => setSelectedSport(e.target.value)}
                    style={{
                      background: 'rgba(30, 41, 59, 0.8)',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      padding: '4px 10px',
                      fontSize: '0.8rem',
                      outline: 'none',
                    }}
                  >
                    {sports.map(s => (
                      <option key={s} value={s}>
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Search player name..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    style={{
                      background: 'rgba(30, 41, 59, 0.8)',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      padding: '4px 12px',
                      fontSize: '0.8rem',
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: '0.8rem', color: '#10B981', fontWeight: 700 }}>
                    {filteredPlayers.length} of {players.length} Ready
                  </span>
                </div>
              </div>

              {/* Ready Players Table */}
              <div className="scout-table-wrapper">
                <table className="scout-table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Sport &amp; Age</th>
                      <th>Attendance Rate</th>
                      <th>Matches Played</th>
                      <th style={{ textAlign: 'right' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPlayers.map(p => {
                      const { hasStar, perfScore } = getPlayerStarInfo(p);
                      return (
                        <tr key={p._id}>
                          <td>
                            <div className="scout-player-cell">
                              <div
                                className="scout-avatar"
                                aria-label={p.name}
                                title={p.name}
                              >
                                {getPlayerInitials(p.name)}
                              </div>
                              <div>
                                <div className="scout-player-name-row">
                                  <span className="scout-player-name">{p.name}</span>
                                  {hasStar && (
                                    <span
                                      className="scout-star"
                                      title={`Performance Star: Score 15+${
                                        perfScore !== null ? ` (Avg: ${perfScore})` : ''
                                      }`}
                                      aria-label="Performance score 15 or above"
                                    >
                                      ⭐
                                    </span>
                                  )}
                                </div>
                                <div className="scout-coach-label">
                                  Coach: {getCoachDisplayName(p.coach)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="scout-sport-badge">
                              {p.sport} &bull; Age {p.age}
                            </span>
                          </td>
                          <td>
                            <span className="scout-attendance-pct">{p.attendanceRate}%</span>
                            <span className="scout-attendance-sessions">
                              ({p.presentSessions || 0}/{p.totalSessions || 0} sessions)
                            </span>
                          </td>
                          <td>
                            <span className="scout-matches-count">
                              {p.matchesPlayed} matches
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <span className="scout-status-pill">
                              <span className="scout-status-icon">✓</span>
                              <span>Trial Eligible</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Trial Squads Section (Read-Only for Scout) */}
        <section style={{ marginTop: '32px' }}>
          <div className="scout-header-row" style={{ marginBottom: '16px' }}>
            <div>
              <h2 className="scout-heading" style={{ fontSize: '1.35rem' }}>Trial Squads</h2>
              <p className="scout-description">
                Selected Ready athletes and sport-specific averages across coach Trial Squads
              </p>
            </div>
          </div>

          <div className="scout-card">
            {loading ? (
              <div className="scout-loading-state">
                <div className="scout-spinner" />
                <span className="scout-state-text">Loading Trial Squads...</span>
              </div>
            ) : trialSquads.length === 0 ? (
              <div className="scout-empty-state">
                <p className="scout-state-text">No Trial Squads have been created yet.</p>
              </div>
            ) : (
              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {trialSquads.map(squad => (
                  <div
                    key={squad._id}
                    style={{
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '12px',
                      padding: '16px',
                      background: 'rgba(15, 23, 42, 0.45)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginBottom: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '1rem', color: '#F8FAFC' }}>{squad.name}</div>
                        <div style={{ fontSize: '0.8rem', color: '#94A3B8' }}>
                          {squad.sport} &bull; {squad.dateKey}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {squad.isShort && (
                          <span
                            style={{
                              padding: '3px 10px',
                              borderRadius: '999px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background: 'rgba(245, 158, 11, 0.15)',
                              color: '#FBBF24',
                              border: '1px solid rgba(245, 158, 11, 0.3)',
                            }}
                          >
                            Short
                          </span>
                        )}
                        <span className="scout-status-pill">
                          <span>{squad.locked ? 'Locked' : 'Unlocked'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="scout-table-wrapper">
                      <table className="scout-table">
                        <thead>
                          <tr>
                            <th>Rank</th>
                            <th>Player</th>
                            <th>Attendance</th>
                            <th>Matches</th>
                            <th style={{ textAlign: 'right' }}>Sport Avg Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(squad.selectedPlayers || []).map(sp => (
                            <tr key={sp.player}>
                              <td>#{sp.rank}</td>
                              <td>
                                <span className="scout-player-name">{sp.name}</span>
                              </td>
                              <td>{sp.attendanceRate}%</td>
                              <td>{sp.matchesPlayed}</td>
                              <td style={{ textAlign: 'right', fontWeight: 700, color: '#10B981' }}>
                                {sp.averageScore !== null && sp.averageScore !== undefined ? sp.averageScore : 'No Score'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
