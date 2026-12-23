import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface BackToTopProps {
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  scrollResetKey?: string | number;
  bottomClassName?: string;
}

/**
 * Floating back-to-top button that stays well above mobile bottom navigation
 * and never overlaps desktop pagination controls.
 */
export const BackToTop: React.FC<BackToTopProps> = ({
  scrollContainerRef,
  scrollResetKey,
  bottomClassName = 'right-4 bottom-20 lg:right-5 lg:bottom-5',
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const checkScroll = () => {
      const containerTop = scrollContainerRef?.current?.scrollTop ?? 0;
      const winTop = window.scrollY;
      setVisible(Math.max(containerTop, winTop) > 640);
    };

    const container = scrollContainerRef?.current;
    window.addEventListener('scroll', checkScroll, { passive: true });
    container?.addEventListener('scroll', checkScroll, { passive: true });
    checkScroll();
    return () => {
      window.removeEventListener('scroll', checkScroll);
      container?.removeEventListener('scroll', checkScroll);
    };
  }, [scrollContainerRef, scrollResetKey]);

  const handleClick = () => {
    if (scrollContainerRef?.current && scrollContainerRef.current.scrollTop > 0) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Вернуться наверх"
      tabIndex={visible ? 0 : -1}
      className={`obs-glass-strong fixed ${bottomClassName} z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.14] text-[#D4D4D8] shadow-lg transition-all duration-200 hover:border-white/[0.24] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.94] ${
        visible
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-2 opacity-0'
      }`}
    >
      <ArrowUp className="h-4 w-4" aria-hidden="true" />
    </button>
  );
};
