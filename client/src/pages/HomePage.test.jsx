import React, { Profiler } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import HomePage from './HomePage';

// Mock the lazy-loaded Three.js 3D canvas to isolate Homepage DOM, scroll, and React render performance
vi.mock('../components/KineticObsidian3DCanvas', () => ({
  default: function MockKineticCanvas({ progressRef }) {
    return (
      <div
        data-testid="mock-3d-canvas"
        data-initial-progress={progressRef?.current ?? 0}
      />
    );
  }
}));

describe('HomePage performance & interactive workflows', () => {
  const originalRaf = window.requestAnimationFrame;
  const originalCancelRaf = window.cancelAnimationFrame;

  beforeEach(() => {
    // Run requestAnimationFrame synchronously for deterministic scroll tests
    window.requestAnimationFrame = (cb) => {
      cb(performance.now());
      return 1;
    };
    window.cancelAnimationFrame = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 });
  });

  afterEach(() => {
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCancelRaf;
    vi.restoreAllMocks();
  });

  it('renders official NIA Group branding, 60 Digital Branch notice, 6 sectors, and lazy 3D canvas', async () => {
    render(<HomePage onNavigateToAuth={vi.fn()} />);

    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading).toHaveTextContent(/NIA GROUP/i);
    expect(heroHeading).toHaveTextContent(/SHAREHOLDER PORTAL/i);
    expect(screen.getByText(/NIA DIGITAL NETWORK/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /60 Digital Branch Locations – Islandwide Coverage/i })
    ).toBeInTheDocument();

    // All 6 official NIA sectors present
    for (const sector of ['REAL ESTATE', 'CONSTRUCTION', 'INVESTMENT', 'TRADING', 'CONSULTANCY', 'SERVICES']) {
      expect(screen.getAllByText(sector).length).toBeGreaterThanOrEqual(1);
    }

    // Lazy 3D canvas resolves cleanly
    expect(await screen.findByTestId('mock-3d-canvas')).toBeInTheDocument();
  });

  it('executes 0 React re-renders and 0 forced layout reflows across 30 rapid scroll frames while updating all 3D chapters', async () => {
    let commitCount = 0;
    const onRender = () => {
      commitCount += 1;
    };

    const { container } = render(
      <Profiler id="HomePage" onRender={onRender}>
        <HomePage onNavigateToAuth={vi.fn()} />
      </Profiler>
    );

    // Wait for lazy 3D canvas Suspense boundary to settle before measuring scroll renders
    await screen.findByTestId('mock-3d-canvas');

    // Configure hero track geometry (420vh ≈ 3780px -> totalScrollable = 2880px)
    const heroTrack = container.querySelector('.h-\\[420vh\\]');
    expect(heroTrack).not.toBeNull();
    Object.defineProperty(heroTrack, 'offsetHeight', { configurable: true, value: 3780 });
    vi.spyOn(heroTrack, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 3780,
      left: 0,
      right: 1440,
      width: 1440,
      height: 3780
    });

    // Trigger resize once to populate cached track metrics
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    const commitsBeforeScroll = commitCount;
    const gbrSpy = vi.spyOn(heroTrack, 'getBoundingClientRect');
    gbrSpy.mockClear();

    const stage1 = screen.getByTestId('hero-stage-1');
    const stage2 = screen.getByTestId('hero-stage-2');
    const stage3 = screen.getByTestId('hero-stage-3');

    const totalScrollable = 3780 - 900; // 2880

    // Sweep 30 rapid scroll positions from 0% to 100%
    for (let i = 0; i <= 30; i++) {
      const p = i / 30;
      window.scrollY = Math.round(totalScrollable * p);
      act(() => {
        window.dispatchEvent(new Event('scroll'));
      });
    }

    // Core performance guarantees: 0 React re-renders & 0 forced layout reflows during scroll
    expect(commitCount).toBe(commitsBeforeScroll);
    expect(gbrSpy).not.toHaveBeenCalled();

    // Verify clean chapter visibility at exact plateaus:
    // 1. Stage 1 Overview (p = 0.0)
    window.scrollY = 0;
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(stage1.style.opacity).toBe('1');
    expect(stage2.style.opacity).toBe('0');
    expect(stage3.style.opacity).toBe('0');

    // 2. Pure 3D Motion Interlude 1 (p = 0.29) — all overlays hidden
    window.scrollY = Math.round(totalScrollable * 0.29);
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(stage1.style.opacity).toBe('0');
    expect(stage2.style.opacity).toBe('0');
    expect(stage3.style.opacity).toBe('0');

    // 3. Stage 2 Digital Network (p = 0.50)
    window.scrollY = Math.round(totalScrollable * 0.50);
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(stage1.style.opacity).toBe('0');
    expect(stage2.style.opacity).toBe('1');
    expect(stage3.style.opacity).toBe('0');

    // 4. Pure 3D Motion Interlude 2 (p = 0.67) — all overlays hidden
    window.scrollY = Math.round(totalScrollable * 0.67);
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(stage1.style.opacity).toBe('0');
    expect(stage2.style.opacity).toBe('0');
    expect(stage3.style.opacity).toBe('0');

    // 5. Stage 3 Diversified Sectors (p = 0.84)
    window.scrollY = Math.round(totalScrollable * 0.84);
    act(() => window.dispatchEvent(new Event('scroll')));
    expect(stage1.style.opacity).toBe('0');
    expect(stage2.style.opacity).toBe('0');
    expect(stage3.style.opacity).toBe('1');
  });

  it('switches workspace preview tabs, toggles FAQ accordion, and triggers auth/preload callbacks', async () => {
    const onNavigateToAuth = vi.fn();
    const onPreloadAuth = vi.fn();
    render(<HomePage onNavigateToAuth={onNavigateToAuth} onPreloadAuth={onPreloadAuth} />);
    await screen.findByTestId('mock-3d-canvas');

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
