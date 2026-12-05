'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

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

export default function SignInForm() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<RoleType>('coach');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotHint, setForgotHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    router.prefetch('/app/scout');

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
      }
    } catch (_) {}
  }, [router]);

  const currentRoleConfig = ROLES.find((r) => r.id === selectedRole) || ROLES[1];

  function handleRoleSelect(roleId: RoleType) {
    setSelectedRole(roleId);
    setError(null);
  }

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

  return (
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
            {loading || isRedirecting ? (
              <>
                <svg className="auth-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                </svg>
                <span>{isRedirecting ? 'Opening workspace...' : 'Signing in...'}</span>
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
  );
}
