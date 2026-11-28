import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AuthSession } from '../types/marketplace';

export type ActiveView = 'browse' | 'dealers' | 'blog' | 'portal' | 'membership' | 'admin';

interface TopBarProps {
  siteName: string;
  siteLogoUrl?: string;
  logoHeightPx?: number;
  activeView: ActiveView;
  session: AuthSession | null;
  onNavigate: (view: ActiveView) => void;
  onOpenSellModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  siteName,
  siteLogoUrl,
  logoHeightPx = 40,
  activeView,
  session,
  onNavigate,
  onOpenSellModal,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: ActiveView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  const isAdmin = session?.role === 'admin';
  const isMember = session?.role === 'member';
  const clampedLogoHeight = Math.max(28, Math.min(56, logoHeightPx || 40));

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-200"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 sm:gap-8 px-4 py-2.5 sm:px-6">
        {/* Zone 1: Top-left Sized Visible Company Logo + Single-Line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('browse')}
          className="inline-flex items-center gap-3 font-display text-left text-lg sm:text-xl font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 min-h-[44px]"
          style={{ color: 'var(--text-primary)' }}
        >
          {siteLogoUrl ? (
            <img
              src={siteLogoUrl}
              alt={`${siteName} logo`}
              style={{ height: `${clampedLogoHeight}px`, maxWidth: '190px' }}
              className="w-auto rounded object-contain shrink-0"
            />
          ) : (
            <svg
              viewBox="0 0 40 40"
              aria-hidden="true"
              style={{ height: `${clampedLogoHeight}px`, width: `${clampedLogoHeight}px` }}
              className="shrink-0"
            >
              <rect
                x="2"
                y="2"
                width="36"
                height="36"
                rx="9"
                fill="var(--accent)"
              />
              <path
                d="M10 25L14.5 14.5C15.1 13.1 16.4 12.2 17.9 12.2H22.1C23.6 12.2 24.9 13.1 25.5 14.5L30 25M12.5 22.5H27.5M14.5 26.5H16.5M23.5 26.5H25.5"
                stroke="var(--accent-fg)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          )}
          <span className="truncate max-w-[175px] sm:max-w-[240px]">{siteName}</span>
        </button>

        {/* Zone 2: 4-5 Concise Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => handleNavClick('browse')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'browse' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Browse Cars
            {activeView === 'browse' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('dealers')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'dealers' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Dealers
            {activeView === 'dealers' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('blog')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'blog' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Car Blog
            {activeView === 'blog' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          {isMember && (
            <button
              type="button"
              onClick={() => handleNavClick('portal')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'portal' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Dashboard
              {activeView === 'portal' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'admin' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Admin Console
              {activeView === 'admin' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          ) : isMember ? (
            <button
              type="button"
              onClick={() => handleNavClick('membership')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'membership' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Plans
              {activeView === 'membership' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('membership')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'membership' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Membership
              {activeView === 'membership' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSellModal}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-transform duration-150 active:scale-[0.98] min-h-[40px]"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            List a Vehicle
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex md:hidden items-center justify-center min-h-[44px] min-w-[44px] p-2 cursor-pointer"
            style={{
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
              border: '1px solid var(--border-color)',
            }}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden border-t px-4 py-3 space-y-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
          }}
        >
          <button
            type="button"
            onClick={() => handleNavClick('browse')}
            className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'browse' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Browse Cars
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('dealers')}
            className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'dealers' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Dealers
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('blog')}
            className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'blog' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Car Blog
          </button>
          {isMember && (
            <button
              type="button"
              onClick={() => handleNavClick('portal')}
              className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
              style={{
                color: activeView === 'portal' ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              Member Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNavClick('membership')}
            className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'membership' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {session ? 'Membership & Plans' : 'Membership & Sign In'}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="flex items-center w-full text-left px-3 min-h-[44px] text-sm font-medium cursor-pointer"
              style={{
                color: activeView === 'admin' ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              Admin Console
            </button>
          )}
          <div className="pt-2 pb-1">
            <button
              type="button"
              onClick={() => {
                onOpenSellModal();
                setMobileMenuOpen(false);
              }}
              className="w-full min-h-[44px] py-2.5 px-4 text-sm font-medium text-center cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              List a Vehicle
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
