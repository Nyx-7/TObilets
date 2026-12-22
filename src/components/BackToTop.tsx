import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface BackToTopProps {
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

export const BackToTop: React.FC<BackToTopProps> = ({ scrollContainerRef }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const checkScroll = () => {
      const windowY = window.scrollY;
      const containerY = scrollContainerRef?.current?.scrollTop ?? 0;
      setVisible(windowY > 420 || containerY > 420);
    };

    checkScroll();
    window.addEventListener('scroll', checkScroll, { passive: true });
    const container = scrollContainerRef?.current;
    container?.addEventListener('scroll', checkScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', checkScroll);
      container?.removeEventListener('scroll', checkScroll);
    };
  }, [scrollContainerRef]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    scrollContainerRef?.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Вернуться наверх"
      tabIndex={visible ? 0 : -1}
      className={`space-glass fixed right-4 bottom-20 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-[#CBD5E1] shadow-lg transition-all duration-200 hover:border-sky-400/40 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.94] md:right-6 md:bottom-6 ${
        visible
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <ArrowUp className="h-4 w-4" aria-hidden="true" />
    </button>
  );
};
