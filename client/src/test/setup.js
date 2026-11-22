import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Safe jsdom polyfills for browser APIs used by the 3D homepage and scroll engine
if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }));
  }

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      constructor(cb) {
        this._cb = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      constructor(cb) {
        this._cb = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.scrollTo) {
    window.scrollTo = vi.fn();
  }
  if (!window.scrollBy) {
    window.scrollBy = vi.fn();
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
}
