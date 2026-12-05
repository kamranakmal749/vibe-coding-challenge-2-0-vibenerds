import React from 'react';

export default function ScoutLoading() {
  return (
    <div className="scout-page" aria-busy="true" aria-label="Loading Scout Radar">
      <header className="scout-navbar">
        <div className="scout-nav-left">
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(255,255,255,0.08)' }} />
          <div className="scout-nav-title-group">
            <span className="scout-nav-title">Maidan Desk</span>
            <span className="scout-nav-subtitle">Scouting Radar</span>
          </div>
        </div>
      </header>

      <main className="scout-container">
        <div className="scout-card" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ height: 22, width: '32%', borderRadius: 8, background: 'rgba(255,255,255,0.08)', marginBottom: 12 }} />
          <div style={{ height: 14, width: '55%', borderRadius: 6, background: 'rgba(255,255,255,0.05)' }} />
        </div>
        <div className="scout-card" style={{ padding: '24px' }}>
          <div style={{ height: 44, width: '100%', borderRadius: 10, background: 'rgba(255,255,255,0.06)', marginBottom: 14 }} />
          <div style={{ height: 44, width: '100%', borderRadius: 10, background: 'rgba(255,255,255,0.04)', marginBottom: 14 }} />
          <div style={{ height: 44, width: '100%', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }} />
        </div>
      </main>
    </div>
  );
}
