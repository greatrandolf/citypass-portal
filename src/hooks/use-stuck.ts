import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, type View } from 'react-native';

/**
 * Web only: whether a `position: sticky` block is currently stuck. Attach `sentinelRef` to a 1 px
 * view placed right before the sticky block. Once the sentinel scrolls out of view above the block,
 * the block is stuck. Always false on native and where IntersectionObserver is missing.
 */
export function useStuck() {
  const sentinelRef = useRef<ComponentRef<typeof View>>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') return;
    // react-native-web renders a View as a DOM element; the RN ref type does not say so.
    const node = sentinelRef.current as unknown as Element | null;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      // Out of view because it scrolled past the top (not because it is still below the fold).
      const scrolledPast = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.height ?? Infinity) / 2;
      setStuck(scrolledPast);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { sentinelRef, stuck };
}
