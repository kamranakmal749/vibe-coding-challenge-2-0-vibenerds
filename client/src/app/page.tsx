import React from 'react';
import Image from 'next/image';
import ThemeToggle from '@/components/ThemeToggle';
import SignInForm from '@/components/SignInForm';

export default function LoginPage() {
  return (
    <div className="split-portal">
      {/* Left Showcase Panel (Server-Rendered) */}
      <aside className="showcase-col" aria-label="Maidan Desk Academy Showcase">
        <div className="showcase-frame">
          <Image
            src="/stadium-morning.jpg"
            alt="Cricket stadium pitch at morning"
            fill
            priority
            quality={75}
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="showcase-img showcase-img-morning"
          />
          <div className="showcase-scrim" aria-hidden="true" />

          <div className="showcase-brand">
            <div className="showcase-logo-wrap">
              <Image
                src="/logo.png"
                alt="Maidan Desk"
                width={28}
                height={28}
                priority
                className="showcase-logo"
              />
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
            <Image
              src="/logo.png"
              alt="Maidan Desk"
              width={30}
              height={30}
              priority
              style={{ objectFit: 'contain' }}
            />
            <span className="mobile-brand-name">Maidan Desk</span>
          </div>

          <ThemeToggle />
        </div>

        <SignInForm />

        <footer className="auth-footer">
          Maidan Desk &bull; Dumka Sports Academy
        </footer>
      </main>
    </div>
  );
}
