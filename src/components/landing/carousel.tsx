"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Horizontal card slider (user, 2026-12-05): the landing page's
 * feature and screenshot cards were stacking into a very long page,
 * so they slide one by one from the right instead. Native swipe on
 * phones (scroll-snap), arrow buttons and dots everywhere. No new
 * dependency — a scroll container + scrollBy.
 *
 * One card per view on a phone, two from sm, three from lg. The
 * active dot follows the scroll position (onScroll, not an effect —
 * the repo lint forbids setState synchronously in an effect).
 *
 * The furthest reachable index is MEASURED from the track, not
 * assumed from the item count: with only 3 screenshot cards at lg
 * all three fit, so there is no second page — Next is disabled and
 * only one dot shows, instead of a clickable Next that does nothing.
 * The measurement runs in a requestAnimationFrame + ResizeObserver
 * callback (never synchronously in the effect) and on scroll.
 */
export function Carousel({
  children,
  label,
  prevLabel,
  nextLabel,
}: {
  children: ReactNode;
  label: string;
  prevLabel: string;
  nextLabel: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [maxIndex, setMaxIndex] = useState(0);
  const count = Children.count(children);

  const step = () => {
    const track = trackRef.current;
    if (!track) return 0;
    const first = track.firstElementChild as HTMLElement | null;
    // Card width + the flex gap (gap-4 = 16px).
    return first ? first.offsetWidth + 16 : track.clientWidth;
  };

  /** Furthest index the track can actually scroll to, from its overflow. */
  const measureMax = () => {
    const track = trackRef.current;
    if (!track) return count - 1;
    const width = step();
    if (width <= 0) return count - 1;
    return Math.max(
      0,
      Math.min(
        count - 1,
        Math.round((track.scrollWidth - track.clientWidth) / width),
      ),
    );
  };

  const goTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(measureMax(), index));
    track.scrollTo({ left: clamped * step(), behavior: "smooth" });
  };

  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const width = step();
    if (width <= 0) return;
    const max = measureMax();
    setMaxIndex(max);
    setActive(
      Math.max(0, Math.min(max, Math.round(track.scrollLeft / width))),
    );
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const update = () => {
      const first = track.firstElementChild as HTMLElement | null;
      const width = first ? first.offsetWidth + 16 : track.clientWidth;
      if (width <= 0) return;
      const max = Math.max(
        0,
        Math.min(
          count - 1,
          Math.round((track.scrollWidth - track.clientWidth) / width),
        ),
      );
      setMaxIndex(max);
      setActive((prev) => Math.min(prev, max));
    };
    const raf = requestAnimationFrame(update);
    const ro = new ResizeObserver(update);
    ro.observe(track);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [count]);

  return (
    <div>
      <div
        ref={trackRef}
        onScroll={onScroll}
        aria-label={label}
        className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {Children.map(children, (child) => (
          <div className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.666rem)]">
            {child}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-center gap-4">
        <button
          type="button"
          aria-label={prevLabel}
          onClick={() => goTo(active - 1)}
          disabled={active === 0}
          className="flex size-10 items-center justify-center rounded-full border border-brand-100 bg-white text-brand-700 shadow-sm transition hover:bg-brand-50 disabled:opacity-40 dark:border-white/10 dark:bg-brand-950 dark:text-brand-300 dark:hover:bg-brand-900"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2" role="tablist" aria-label={label}>
          {Array.from({ length: maxIndex + 1 }, (_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-label={`${index + 1} / ${maxIndex + 1}`}
              onClick={() => goTo(index)}
              className={
                index === active
                  ? "h-2 w-6 rounded-full bg-brand-600"
                  : "h-2 w-2 rounded-full bg-brand-200 transition hover:bg-brand-400 dark:bg-brand-800"
              }
            />
          ))}
        </div>
        <button
          type="button"
          aria-label={nextLabel}
          onClick={() => goTo(active + 1)}
          disabled={active >= maxIndex}
          className="flex size-10 items-center justify-center rounded-full border border-brand-100 bg-white text-brand-700 shadow-sm transition hover:bg-brand-50 disabled:opacity-40 dark:border-white/10 dark:bg-brand-950 dark:text-brand-300 dark:hover:bg-brand-900"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
