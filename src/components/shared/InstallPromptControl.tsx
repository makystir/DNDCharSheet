import { useState, useCallback, useEffect, useRef } from 'react';
import { Download, X } from 'lucide-react';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { readIosEnvironment, shouldShowIosInstallHint } from '../../logic/ios-install';
import styles from './InstallPromptControl.module.css';

// `InstallHintBanner` (below) still owns its own `useInstallPrompt` instance —
// it is a distinct app-shell surface, not the Settings control.

/**
 * PWA install affordances.
 *
 * Two surfaces share the `useInstallPrompt` hook:
 *  - `InstallPromptControl`: an explicit install button rendered inside Settings.
 *    It renders nothing when the app cannot be installed (unsupported browser or
 *    already installed) so Settings never shows a dead control.
 *  - `InstallHintBanner`: a subtle, one-time dismissible hint mounted in the app
 *    shell (outside Settings) that points users at the install option. Its
 *    dismissal is persisted in localStorage so it is shown at most once.
 */

const HINT_DISMISSED_KEY = 'dnd-install-hint-dismissed';
/** Separate key: the iOS steps are a different hint from the Chromium install prompt. */
const IOS_HINT_DISMISSED_KEY = 'dnd-ios-install-hint-dismissed';

function isHintDismissed(key: string = HINT_DISMISSED_KEY): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function persistHintDismissal(key: string = HINT_DISMISSED_KEY): void {
  try {
    localStorage.setItem(key, 'true');
  } catch {
    // Graceful fallback — localStorage unavailable or quota exceeded.
  }
}

/**
 * Explicit install button for the Settings page. Hidden entirely when the app
 * is not installable.
 *
 * Presentational: the install state is supplied by the parent (SettingsPage),
 * which owns the single `useInstallPrompt` instance and already gates the
 * surrounding "Install App" card on `canInstall`. Keeping this control
 * prop-driven avoids a second hook instance (and a second set of
 * beforeinstallprompt/appinstalled listeners) for the same surface.
 */
export interface InstallPromptControlProps {
  canInstall: boolean;
  promptInstall: () => void | Promise<void>;
}

export function InstallPromptControl({ canInstall, promptInstall }: InstallPromptControlProps) {
  if (!canInstall) return null;

  return (
    <button
      type="button"
      className={styles.installBtn}
      onClick={() => {
        void promptInstall();
      }}
    >
      <Download size={16} aria-hidden="true" />
      <span>Install App</span>
    </button>
  );
}

/**
 * C7: the hint is fixed to the bottom edge, so on the first-run page it covered the lower part of the
 * content. While it is mounted, pad the bottom of the page by its height so the content can scroll clear of it.
 */
function useReserveBottomSpace() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const previous = document.body.style.paddingBottom;
    const apply = () => {
      document.body.style.paddingBottom = el.offsetHeight + 'px';
    };
    apply();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      document.body.style.paddingBottom = previous;
    };
  });
  return ref;
}/**
 * One-time, dismissible hint shown outside Settings when the app is installable
 * and the hint has not been dismissed before. Activating it triggers the browser
 * install prompt; dismissing it persists so it never returns.
 */
export function InstallHintBanner() {
  const { canInstall, promptInstall } = useInstallPrompt();
  const hintRef = useReserveBottomSpace();
  const [dismissed, setDismissed] = useState(() => isHintDismissed());
  // UX report P4: iOS/iPadOS never fires beforeinstallprompt, so explain the
  // manual route there (not shown when already running from the Home Screen).
  const [iosDismissed, setIosDismissed] = useState(() => isHintDismissed(IOS_HINT_DISMISSED_KEY));
  const [showIos] = useState(() => shouldShowIosInstallHint(readIosEnvironment()));

  const dismiss = useCallback(() => {
    persistHintDismissal();
    setDismissed(true);
  }, []);

  const install = useCallback(() => {
    void promptInstall();
    // Once the user has acted on the prompt, the hint has served its purpose.
    persistHintDismissal();
    setDismissed(true);
  }, [promptInstall]);

  if (showIos && !iosDismissed) {
    return (
      <div ref={hintRef} className={styles.hint} role="status" aria-live="polite">
        <span className={styles.hintMessage}>
          Install this app: tap the Share button in your browser, then Add to Home Screen. An
          installed app keeps your characters safer than a browser tab.
        </span>
        <div className={styles.hintActions}>
          <button
            type="button"
            className={styles.hintDismissBtn}
            onClick={() => {
              persistHintDismissal(IOS_HINT_DISMISSED_KEY);
              setIosDismissed(true);
            }}
            aria-label="Dismiss install hint"
            title="Dismiss"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  // Only ever shown when installable and not previously dismissed.
  if (!canInstall || dismissed) return null;

  return (
    <div ref={hintRef} className={styles.hint} role="status" aria-live="polite">
      <span className={styles.hintMessage}>
        Install this app for quick offline access.
      </span>
      <div className={styles.hintActions}>
        <button type="button" className={styles.hintInstallBtn} onClick={install}>
          <Download size={16} aria-hidden="true" />
          <span>Install</span>
        </button>
        <button
          type="button"
          className={styles.hintDismissBtn}
          onClick={dismiss}
          aria-label="Dismiss install hint"
          title="Dismiss"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
