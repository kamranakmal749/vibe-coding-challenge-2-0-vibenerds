'use client';

import React, { useState, useEffect, useRef } from 'react';

type RoleType = 'admin' | 'coach' | 'scout' | 'player';

interface RoleConfig {
  id: RoleType;
  label: string;
  title: string;
  subtitle: string;
  usernamePlaceholder: string;
}

const ROLES: RoleConfig[] = [
  {
    id: 'admin',
    label: 'Admin',
    title: 'Admin sign in',
    subtitle: 'Manage academy staff, athletes, and operations.',
    usernamePlaceholder: 'e.g. admin',
  },
  {
    id: 'coach',
    label: 'Coach',
    title: 'Coach sign in',
    subtitle: 'Access training sessions, rosters, and match sheets.',
    usernamePlaceholder: 'e.g. coach',
  },
  {
    id: 'scout',
    label: 'Scout',
    title: 'Scout sign in',
    subtitle: 'Review trial-ready athletes and selection squads.',
    usernamePlaceholder: 'e.g. scout',
  },
  {
    id: 'player',
    label: 'Player',
    title: 'Player sign in',
    subtitle: 'View your attendance, match scores, and trial status.',
    usernamePlaceholder: 'e.g. md260001',
  },
];

export default function LoginPage() {
  const [selectedRole, setSelectedRole] = useState<RoleType>('coach');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotHint, setForgotHint] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('theme');
      const initial = stored === 'light' ? 'light' : 'dark';
      setTheme(initial);
      document.documentElement.classList.toggle('dark', initial === 'dark');
    } catch (_) {}

    try {
      const token = localStorage.getItem('token');
      const user = localStorage.getItem('user');
      if (token && user) {
        try {
          const parsed = JSON.parse(user);
          if (parsed?.role === 'scout') {
            window.location.replace('/app/scout');
            return;
          }
        } catch (_) {}
        window.location.replace('/app');
        return;
      }
    } catch (_) {}
    setIsCheckingAuth(false);
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem('theme', next);
    } catch (_) {}
  }

  const currentRoleConfig = ROLES.find((r) => r.id === selectedRole) || ROLES[1];

  function handleTabKeyDown(e: React.KeyboardEvent, index: number) {
    let nextIndex = index;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (index + 1) % ROLES.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = (index - 1 + ROLES.length) % ROLES.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = ROLES.length - 1;
    } else {
      return;
    }

    const nextRole = ROLES[nextIndex];
    handleRoleSelect(nextRole.id);
    tabRefs.current[nextIndex]?.focus();
  }

  function handleRoleSelect(roleId: RoleType) {
    setSelectedRole(roleId);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || isRedirecting) return;

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: trimmedUser,
          password,
          expectedRole: selectedRole,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Invalid credentials');
        setLoading(false);
        return;
      }

      if (data.token && data.user) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        sessionStorage.removeItem('maidan_auth_redirected');
      }

      setIsRedirecting(true);
      if (data.user?.role === 'scout') {
        window.location.replace('/app/scout');
      } else {
        window.location.replace('/app');
      }
    } catch (_) {
      setError('Cannot connect to server. Please try again.');
      setLoading(false);
    }
  }

  if (isCheckingAuth || isRedirecting) {
    return (
      <div className="split-portal" style={{ placeItems: 'center', display: 'grid' }}>
        <img src="/logo.png" alt="Maidan Desk" style={{ width: 44, height: 44, objectFit: 'contain' }} />
      </div>
    );
  }

  return (
    <div className="split-portal">
      {/* Left Showcase Panel */}
      <aside className="showcase-col" aria-label="Maidan Desk Academy Showcase">
        <div className="showcase-frame">
          <img
            src="/stadium-dusk.jpg"
            alt=""
            className="showcase-img showcase-img-dusk"
          />
          <img
            src="/stadium-morning.jpg"
            alt=""
            className="showcase-img showcase-img-morning"
          />
          <div className="showcase-scrim" aria-hidden="true" />

          <div className="showcase-brand">
            <div className="showcase-logo-wrap">
              <img src="/logo.png" alt="Maidan Desk" className="showcase-logo" />
            </div>
            <span className="showcase-brand-name">Maidan Desk</span>
          </div>

          <div className="showcase-bottom">
            <h1 className="showcase-headline">
              Built for the academy.
              <br />
              Ready for match day.
            </h1>
            <p className="showcase-subline">
              Player analytics, batch schedules, and scouting workflows for Dumka Sports Academy.
            </p>
            <div className="telemetry-strip">
              <div className="telemetry-grid" style={{ marginTop: 0 }}>
                <div className="telemetry-cell">
                  <div className="telemetry-val">4 Roles</div>
                  <div className="telemetry-lbl">Academy Portals</div>
                </div>
                <div className="telemetry-cell">
                  <div className="telemetry-val">Live Nets</div>
                  <div className="telemetry-lbl">Session Rosters</div>
                </div>
                <div className="telemetry-cell">
                  <div className="telemetry-val">Match Logs</div>
                  <div className="telemetry-lbl">Trial Readiness</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Auth Canvas */}
      <main className="auth-col">
        <div className="auth-topbar">
          <div className="mobile-brand">
            <img src="/logo.png" alt="Maidan Desk" style={{ height: 30, width: 'auto', objectFit: 'contain' }} />
            <span className="mobile-brand-name">Maidan Desk</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="theme-toggle-pill"
          >
            <span className={`theme-toggle-icon${theme === 'light' ? ' active' : ''}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            </span>
            <span className={`theme-toggle-icon${theme === 'dark' ? ' active' : ''}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            </span>
          </button>
        </div>

        <div className="auth-center">
          <div role="tablist" aria-label="Select portal role" className="role-segmented">
            {ROLES.map((role, idx) => {
              const isSelected = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`tab-${role.id}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`panel-${role.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  disabled={loading || isRedirecting}
                  onClick={() => handleRoleSelect(role.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`role-tab-btn${isSelected ? ' active' : ''}`}
                >
                  {role.label}
                </button>
              );
            })}
          </div>

          <div
            id={`panel-${currentRoleConfig.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${currentRoleConfig.id}`}
          >
            <h2 className="auth-heading">{currentRoleConfig.title}</h2>
            <p className="auth-subtitle">{currentRoleConfig.subtitle}</p>

            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              <div className="auth-field">
                <label htmlFor="login-username" className="auth-label">
                  Username or email
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={currentRoleConfig.usernamePlaceholder}
                  disabled={loading || isRedirecting}
                  className="auth-input"
                  required
                />
              </div>

              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="login-password" className="auth-label">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotHint((prev) => !prev)}
                    className="auth-forgot-btn"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading || isRedirecting}
                    className="auth-input has-toggle"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="auth-eye-btn"
                  >
                    {showPassword ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {forgotHint && (
                <div className="auth-info" role="status">
                  Contact your academy Admin to issue a temporary password reset.
                </div>
              )}

              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || isRedirecting}
                className="auth-submit"
              >
                {loading ? (
                  <>
                    <svg className="auth-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <svg className="auth-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        <footer className="auth-footer">
          Maidan Desk &bull; Dumka Sports Academy
        </footer>
      </main>
    </div>
  );
}
