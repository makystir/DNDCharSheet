import { useState, useEffect, useRef, useCallback } from 'react';
import type { ReactNode } from 'react';
import { ChevronUp } from 'lucide-react';
import { PageTransition } from '../shared/PageTransition';
import { OfflineIndicator } from '../shared/OfflineIndicator';
import styles from './PageContainer.module.css';
interface PageContainerProps {
  children: ReactNode;
  pageKey: string;
  /**
   * Content kept above the routed page and outside its crossfade (the vitals bar). It is a direct
   * child of the main region so a sticky header inside it sticks for the whole page.
   */
  header?: ReactNode;
}
/**
 * The routed main-content region. Renders the `<main id="main-content">`
 * landmark (the skip-link target), moves focus to it on every route change so
 * keyboard/screen-reader users land on the new page, provides a scroll-to-top
 * affordance, and wraps content in a PageTransition crossfade.
 *
 * The page scrolls with the window (the region has no fixed height), so the
 * scroll-to-top affordance listens to and scrolls the window.
 */
export function PageContainer({ children, pageKey, header }: PageContainerProps) {
  const ref = useRef<HTMLElement>(null);
  const [showScroll, setShowScroll] = useState(false);
  const handleScroll = useCallback(() => {
    setShowScroll(window.scrollY > 300);
  }, []);
  useEffect(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);
  // Move focus to the main region on route change so keyboard users follow the
  // navigation (FR-5 / review #1). The region is tabIndex=-1 so it is
  // programmatically focusable without entering the tab order. A page that already put focus on one of its
  // own controls when it mounted (the Play page's search box) keeps it.
  useEffect(() => {
    const main = ref.current;
    if (main && document.activeElement !== main && main.contains(document.activeElement)) return;
    main?.focus();
  }, [pageKey]);
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <main ref={ref} id="main-content" tabIndex={-1} className={styles.container}>
      <div className={styles.offlineWrapper}>
        <OfflineIndicator />
      </div>
      {header}
      <PageTransition pageKey={pageKey}>{children}</PageTransition>
      {showScroll && (
        <button
          type="button"
          onClick={scrollToTop}
          className={styles.scrollBtn}
          aria-label="Scroll to top"
        >
          <ChevronUp size={20} />
        </button>
      )}
    </main>
  );
}
