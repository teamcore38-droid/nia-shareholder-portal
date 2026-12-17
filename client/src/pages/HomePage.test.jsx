import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import HomePage from './HomePage';

describe('HomePage responsive campus hero & interactive workflows', () => {
  it('renders official NIA Group branding, responsive WebP corporate campus hero, 60 Digital Branch notice, and 6 sectors', () => {
    const { container } = render(<HomePage onNavigateToAuth={vi.fn()} />);

    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading).toHaveTextContent(/NIA GROUP/i);
    expect(heroHeading).toHaveTextContent(/SHAREHOLDER PORTAL/i);
    expect(screen.getByText(/NIA DIGITAL NETWORK/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /60 Digital Branch Locations – Islandwide Coverage/i })
    ).toBeInTheDocument();

    // Responsive Corporate Campus WebP hero backdrop with high fetch priority & no heavy 3D canvas
    const heroImg = screen.getByAltText(/NIA Corporate Campus Hero Backdrop/i);
    expect(heroImg).toHaveAttribute('src', '/nia-campus-mobile.webp');
    expect(heroImg).toHaveAttribute('loading', 'eager');
    expect(heroImg).toHaveAttribute('fetchpriority', 'high');
    const desktopSource = container.querySelector('picture source[media="(min-width: 768px)"]');
    expect(desktopSource).toHaveAttribute('srcset', '/nia-campus-desktop.webp');
    expect(container.querySelector('canvas')).toBeNull();

    // All 6 official NIA sectors present
    for (const sector of ['REAL ESTATE', 'CONSTRUCTION', 'INVESTMENT', 'TRADING', 'CONSULTANCY', 'SERVICES']) {
      expect(screen.getAllByText(sector).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('switches workspace preview tabs, toggles FAQ accordion, mobile drawer, and triggers auth/preload callbacks', () => {
    const onNavigateToAuth = vi.fn();
    const onPreloadAuth = vi.fn();
    render(<HomePage onNavigateToAuth={onNavigateToAuth} onPreloadAuth={onPreloadAuth} />);

    // Tab switching
    expect(screen.getByText(/Complete Clarity on Every Unit Held/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Administration & Registry/i }));
    expect(screen.getByText(/Dual-Control Approvals & Ledger Integrity/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Document Vault/i }));
    expect(screen.getByText(/Official Verification At Your Fingertips/i)).toBeInTheDocument();

    // FAQ accordion toggle
    const faq2Btn = screen.getByRole('button', {
      name: /Do the 60 Digital Branch Locations represent 60 new physical office buildings/i
    });
    fireEvent.click(faq2Btn);
    expect(
      screen.getByText(/do not represent 60 new physical office buildings\. All official digital/i)
    ).toBeInTheDocument();

    // Mobile drawer toggle
    const menuToggle = screen.getByRole('button', { name: /Toggle Navigation/i });
    fireEvent.click(menuToggle);
    expect(screen.getByText(/NIA Group Navigation/i)).toBeInTheDocument();
    fireEvent.click(menuToggle);
    expect(screen.queryByText(/NIA Group Navigation/i)).not.toBeInTheDocument();

    // Auth CTA & hover preload
    const accessBtn = screen.getByRole('button', { name: /Access Dashboard/i });
    fireEvent.mouseEnter(accessBtn);
    expect(onPreloadAuth).toHaveBeenCalledTimes(1);
    fireEvent.click(accessBtn);
    expect(onNavigateToAuth).toHaveBeenCalledWith('signin');

    const activateBtn = screen.getByRole('button', { name: /Activate Account Invite/i });
    fireEvent.click(activateBtn);
    expect(onNavigateToAuth).toHaveBeenCalledWith('activate');
  });
});
