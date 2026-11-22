import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock Three.js WebGLRenderer & PMREMGenerator cleanly for jsdom unit tests
const mockDispose = vi.fn();
const mockRender = vi.fn();
const mockSetPixelRatio = vi.fn();
const mockSetSize = vi.fn();
let shouldFailWebGL = false;

vi.mock('three', async () => {
  const actual = await vi.importActual('three');
  return {
    ...actual,
    WebGLRenderer: class MockWebGLRenderer {
      constructor() {
        if (shouldFailWebGL) {
          throw new Error('WebGL context unavailable');
        }
        this.domElement = document.createElement('canvas');
        this.toneMapping = null;
        this.toneMappingExposure = 1;
        this.outputColorSpace = null;
      }
      setClearColor() {}
      setPixelRatio(val) {
        mockSetPixelRatio(val);
      }
      setSize(w, h) {
        mockSetSize(w, h);
      }
      render(scene, camera) {
        mockRender(scene, camera);
      }
      dispose() {
        mockDispose();
      }
    },
    PMREMGenerator: class MockPMREMGenerator {
      compileEquirectangularShader() {}
      fromScene() {
        return {
          texture: {},
          dispose: vi.fn()
        };
      }
      dispose() {}
    }
  };
});

import KineticObsidian3DCanvas from './KineticObsidian3DCanvas';

// Minimal stub 2D context so procedural PBR atlas generation runs cleanly in jsdom
function createMockCanvas2DContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    rect: noop,
    roundRect: noop,
    clip: noop,
    translate: noop,
    scale: noop,
    fillRect: noop,
    strokeRect: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    stroke: noop,
    fill: noop,
    fillText: noop,
    drawImage: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad
  };
}

describe('KineticObsidian3DCanvas lifecycle & resilient fallbacks', () => {
  let getContextSpy;
  let rafQueue = [];
  const origRaf = window.requestAnimationFrame;
  const origCancelRaf = window.cancelAnimationFrame;

  beforeEach(() => {
    shouldFailWebGL = false;
    mockDispose.mockClear();
    mockRender.mockClear();
    mockSetPixelRatio.mockClear();
    mockSetSize.mockClear();
    rafQueue = [];

    getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(() => createMockCanvas2DContext());

    window.requestAnimationFrame = vi.fn((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCancelRaf;
    getContextSpy?.mockRestore();
    vi.restoreAllMocks();
  });

  it('renders static obsidian fallback immediately when prefers-reduced-motion is enabled', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const progressRef = { current: 0 };

    render(<KineticObsidian3DCanvas progressRef={progressRef} />);

    const img = screen.getByAltText(/NIA Kinetic Obsidian and Gold 3D Sculpture/i);
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/kinetic-obsidian-fallback.jpg');
    expect(mockRender).not.toHaveBeenCalled();
  });

  it('gracefully falls back to static artwork when WebGL context creation throws', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    shouldFailWebGL = true;
    const progressRef = { current: 0 };

    render(<KineticObsidian3DCanvas progressRef={progressRef} />);

    const img = screen.getByAltText(/NIA Kinetic Obsidian and Gold 3D Sculpture/i);
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/kinetic-obsidian-fallback.jpg');
  });

  it('mounts WebGL canvas with smooth first-frame fade-in, animates across scroll, and disposes cleanly on unmount', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    const progressRef = { current: 0 };

    const { container, unmount } = render(<KineticObsidian3DCanvas progressRef={progressRef} />);
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas.style.opacity).toBe('0');

    // Execute first animation frame -> renders scene and fades canvas to opacity 1
    expect(rafQueue.length).toBe(1);
    rafQueue.shift()(16.6);
    expect(mockRender).toHaveBeenCalledTimes(1);
    expect(canvas.style.opacity).toBe('1');

    // Scroll to mid-stage and execute another frame without errors
    progressRef.current = 0.5;
    rafQueue.shift()(33.2);
    expect(mockRender).toHaveBeenCalledTimes(2);

    // Unmount disposes WebGL resources and detaches canvas
    unmount();
    expect(mockDispose).toHaveBeenCalledTimes(1);
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(container.querySelector('canvas')).toBeNull();
  });
});
