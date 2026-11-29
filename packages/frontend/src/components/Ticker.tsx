import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

// Reading speed of the scroll, how long the text rests before it first
// moves, and the blank left between its end and its next pass.
const SCROLL_PX_PER_S = 40;
const PAUSE_MS = 1500;
const GAP_PX = 48;

interface TickerProps {
  children: ReactNode;
  /** Changes whenever the text changes, to re-measure and restart the scroll. */
  contentKey: string;
  className?: string;
}

/**
 * One line of text that, when it doesn't fit, scrolls slowly in an endless
 * loop: a second copy follows the first one, so the start of the text comes
 * back in from the right as its end leaves on the left, without ever jumping
 * back. Text that fits stays still and centered. With reduced motion,
 * overflowing text wraps onto several lines instead.
 */
export function Ticker({ children, contentKey, className }: TickerProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const itemRef = useRef<HTMLSpanElement>(null);
  // Width of one copy of the text when it overflows, 0 when it fits.
  const [textWidth, setTextWidth] = useState(0);
  const [reducedMotion] = useState(
    () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const item = itemRef.current;
    if (!outer || !item || reducedMotion) return;
    const measure = () => {
      const width = item.getBoundingClientRect().width;
      setTextWidth(width > outer.clientWidth ? width : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(item);
    return () => observer.disconnect();
  }, [contentKey, reducedMotion]);

  const scrolling = textWidth > 0 && !reducedMotion;

  useEffect(() => {
    const inner = innerRef.current;
    if (!scrolling || !inner) return;
    // Exactly one copy and its gap: the second copy ends where the first one
    // started, so each new iteration is indistinguishable from the last frame.
    const distance = textWidth + GAP_PX;
    const animation = inner.animate([{ transform: "translateX(0)" }, { transform: `translateX(-${distance}px)` }], {
      duration: (distance / SCROLL_PX_PER_S) * 1000,
      delay: PAUSE_MS,
      iterations: Infinity,
      easing: "linear",
    });
    return () => animation.cancel();
  }, [scrolling, textWidth, contentKey]);

  const stateClass = reducedMotion ? " ticker--wrap" : scrolling ? " ticker--scrolling" : "";
  const itemStyle = scrolling ? { marginRight: GAP_PX } : undefined;
  return (
    <div ref={outerRef} className={`ticker${stateClass}${className ? ` ${className}` : ""}`}>
      <span ref={innerRef} className="ticker__content">
        <span ref={itemRef} className="ticker__item" style={itemStyle}>
          {children}
        </span>
        {scrolling && (
          <span className="ticker__item" style={itemStyle} aria-hidden="true">
            {children}
          </span>
        )}
      </span>
    </div>
  );
}
