/**
 * iOS / iPadOS install-hint detection (UX report P4). Presentation only, no game
 * mechanics.
 *
 * iOS never fires `beforeinstallprompt`, so players there get no install
 * affordance unless the app explains the manual route (Share, then Add to Home
 * Screen). iPadOS 13+ reports itself as "Macintosh", so it is told apart by
 * touch support. Whether the hint renders correctly and the Share-sheet wording
 * matches the installed iOS version can only be confirmed on a real device.
 */
export interface IosEnvironment {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** `navigator.standalone` (iOS) or the `display-mode: standalone` media query. */
  standalone: boolean;
}

export function isIosDevice(env: Pick<IosEnvironment, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  if (/iPad|iPhone|iPod/.test(env.userAgent)) return true;
  // iPadOS 13+ desktop-class user agent.
  return env.platform === 'MacIntel' && env.maxTouchPoints > 1;
}

/** True when the iOS "Add to Home Screen" steps should be offered. */
export function shouldShowIosInstallHint(env: IosEnvironment): boolean {
  return isIosDevice(env) && !env.standalone;
}

/** Read the live browser environment (SSR/test safe). */
export function readIosEnvironment(): IosEnvironment {
  if (typeof navigator === 'undefined') {
    return { userAgent: '', platform: '', maxTouchPoints: 0, standalone: false };
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  let standalone = nav.standalone === true;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      standalone = standalone || window.matchMedia('(display-mode: standalone)').matches;
    }
  } catch {
    // matchMedia unavailable: rely on navigator.standalone.
  }
  return {
    userAgent: nav.userAgent ?? '',
    platform: nav.platform ?? '',
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone,
  };
}
