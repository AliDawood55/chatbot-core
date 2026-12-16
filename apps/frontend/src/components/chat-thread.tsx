import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Language } from '../i18n';

export function ChatThread({ children, language, resetKey, posting }: {
  children: ReactNode; language: Language; resetKey?: string | undefined; posting: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [hasNewerItems, setHasNewerItems] = useState(false);

  function jump() {
    const element = viewport.current;
    if (!element) return;
    following.current = true;
    element.scrollTop = element.scrollHeight;
    setHasNewerItems(false);
  }

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element || !content.current) return;
    const observer = new ResizeObserver(() => {
      if (following.current) jump();
      else setHasNewerItems(element.scrollHeight - element.clientHeight - element.scrollTop > 72);
    });
    observer.observe(content.current);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => { jump(); }, [resetKey]);
  useLayoutEffect(() => { if (posting) jump(); }, [posting]);

  function updatePosition() {
    const element = viewport.current;
    if (!element) return;
    following.current = element.scrollHeight - element.clientHeight - element.scrollTop <= 72;
    setHasNewerItems(!following.current);
  }

  const label = language === 'ar' ? 'انتقل لآخر المحادثة' : 'Jump to latest';
  return <div className="thread-frame">
    <div className="thread" ref={viewport} onScroll={updatePosition}>
      <div className="thread-content" ref={content}>{children}</div>
    </div>
    {hasNewerItems && <button className="jump-latest" type="button" title={label} aria-label={label} onClick={jump}>
      <span aria-hidden="true">↓</span>
    </button>}
  </div>;
}
