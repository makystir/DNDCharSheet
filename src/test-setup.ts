import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';

// jsdom does not implement matchMedia; the shell (useMediaQuery, PageTransition,
// Navigation) reads it. Provide a minimal non-matching stub so components render
// under test. Returns matches:false so the desktop branch is exercised.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

// jsdom does not implement scrollIntoView / scrollTo; the mobile nav and the
// scroll-to-top button call them. Stub as no-ops.
if (typeof Element !== 'undefined') {
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
  }
  if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = () => {};
  }
}

// Global cleanup so no test sees storage or DOM state left by the previous one.
// Mock and stub restoration (restoreMocks, unstubGlobals, unstubEnvs) is set in
// vite.config.ts. Per-file localStorage.clear() calls are now redundant.
afterEach(() => {
  if (typeof localStorage !== 'undefined') localStorage.clear();
  if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
  if (typeof document !== 'undefined') {
    document.body.style.cssText = '';
    document.documentElement.style.cssText = '';
  }
});