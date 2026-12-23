"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Trust & security steps (user, 2026-12-06): the TechTwist-style
 * infographic — a rich brand-gradient panel with white wave ribbons,
 * a winding dotted S-path down the middle, and white pill cards
 * alternating left/right, each with a glossy brand icon circle, a
 * pointer triangle toward the path, and a big STEP 01–04 label.
 *
 * Scroll animation (user, 2026-12-06 21:02): scrolling down reveals
 * the next step (card + label fade and rise into place); the dotted
 * line grows down with them, joining each step to the next; scrolling
 * back up reverses it — steps hide again and the line shrinks back.
 * An IntersectionObserver toggles each row both ways (in view =
 * revealed, out of view = hidden), and the line's clip-path follows
 * the count of revealed steps, with a transition so it draws and
 * un-draws smoothly instead of jumping. Reduced-motion users see
 * everything at once, with no animation.
 */
export function TrustSteps({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: { title: string; body: string; icon: ReactNode }[];
}) {
  const count = items.length;
  const [revealed, setRevealed] = useState<boolean[]>(() =>
    Array.from({ length: count }, () => false),
  );
  const [reduceMotion, setReduceMotion] = useState(false);
  const reduceMotionRef = useRef(false);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    // setState lives in the rAF / observer callbacks, never
    // synchronously in this effect (repo lint rule).
    const raf = requestAnimationFrame(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        reduceMotionRef.current = true;
        setReduceMotion(true);
        setRevealed(Array.from({ length: count }, () => true));
      }
    });
    const observer = new IntersectionObserver(
      (entries) => {
        if (reduceMotionRef.current) return;
        for (const entry of entries) {
          const index = Number(
            (entry.target as HTMLElement).dataset.index,
          );
          setRevealed((prev) => {
            if (prev[index] === entry.isIntersecting) return prev;
            const next = [...prev];
            next[index] = entry.isIntersecting;
            return next;
          });
        }
      },
      { threshold: 0.3, rootMargin: "0px 0px -8% 0px" },
    );
    rowRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [count]);

  const revealedCount = revealed.filter(Boolean).length;
  const lineHiddenBottom =
    count === 0 ? 100 : 100 - (revealedCount / count) * 100;

  return (
    <section className="relative mt-16 overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-800 via-brand-600 to-brand-900 px-4 py-10 sm:px-10 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.18),transparent_65%)]"
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 -top-4 w-64 sm:w-80"
        viewBox="0 0 300 120"
        fill="none"
      >
        <path
          d="M -10 80 C 60 20, 140 110, 310 30"
          stroke="white"
          strokeOpacity="0.18"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M -10 100 C 70 40, 150 120, 310 60"
          stroke="white"
          strokeOpacity="0.1"
          strokeWidth="20"
          strokeLinecap="round"
        />
        <path
          d="M -10 55 C 50 0, 130 80, 310 5"
          stroke="white"
          strokeOpacity="0.08"
          strokeWidth="26"
          strokeLinecap="round"
        />
      </svg>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-4 -right-8 w-64 rotate-180 sm:w-80"
        viewBox="0 0 300 120"
        fill="none"
      >
        <path
          d="M -10 80 C 60 20, 140 110, 310 30"
          stroke="white"
          strokeOpacity="0.18"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M -10 100 C 70 40, 150 120, 310 60"
          stroke="white"
          strokeOpacity="0.1"
          strokeWidth="20"
          strokeLinecap="round"
        />
        <path
          d="M -10 55 C 50 0, 130 80, 310 5"
          stroke="white"
          strokeOpacity="0.08"
          strokeWidth="26"
          strokeLinecap="round"
        />
      </svg>
      <h2 className="relative text-center text-3xl font-bold tracking-tight text-white sm:text-4xl">
        {title}
      </h2>
      <p className="relative mx-auto mt-3 max-w-2xl text-center text-white/80">
        {subtitle}
      </p>
      <div className="relative mt-10 space-y-6 sm:space-y-8">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{
            clipPath: `inset(0 0 ${lineHiddenBottom}% 0)`,
            transition: reduceMotion ? "none" : "clip-path 700ms ease",
          }}
        >
          <path
            d="M 50 0 C 78 6, 22 19, 50 25 C 78 31, 22 44, 50 50 C 78 56, 22 69, 50 75 C 78 81, 22 94, 50 100"
            fill="none"
            stroke="white"
            strokeOpacity="0.7"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            pathLength={100}
            strokeDasharray="0.1 4"
            strokeLinecap="round"
          />
        </svg>
        {items.map((item, index) => {
          const cardOnLeft = index % 2 === 0;
          const isRevealed = revealed[index] ?? false;
          return (
            <div
              key={item.title}
              ref={(el) => {
                rowRefs.current[index] = el;
              }}
              data-index={index}
              className={`trust-step relative z-10 flex items-center gap-2 sm:gap-4 ${
                cardOnLeft ? "" : "flex-row-reverse"
              } ${
                reduceMotion
                  ? ""
                  : "transition-all duration-700 ease-out"
              } ${
                isRevealed
                  ? "translate-y-0 opacity-100"
                  : "translate-y-6 opacity-0"
              }`}
            >
              <div
                className={`relative flex min-w-0 flex-1 items-center gap-2.5 rounded-[1.75rem] bg-white p-3.5 sm:gap-3 sm:p-5 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.35)] ${
                  cardOnLeft ? "flex-row-reverse" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 size-3.5 -translate-y-1/2 rotate-45 bg-white ${
                    cardOnLeft ? "-right-1.5" : "-left-1.5"
                  }`}
                />
                <span className="flex size-11 shrink-0 sm:size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 via-brand-600 to-brand-800 text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] ring-2 ring-brand-100">
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-bold text-slate-900 sm:text-lg">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 sm:text-sm">
                    {item.body}
                  </span>
                </span>
              </div>
              <span className="hidden w-6 shrink-0 justify-center sm:flex">
                <span className="relative size-5">
                  <span className="absolute inset-0 rounded-full border-2 border-white/90" />
                  <span className="absolute inset-0 m-auto size-1.5 rounded-full bg-white" />
                </span>
              </span>
              <div className="w-12 shrink-0 text-center sm:w-28">
                <p className="text-xs font-bold tracking-wide text-white sm:text-2xl">
                  STEP
                </p>
                <p className="text-3xl font-black leading-none text-brand-950 sm:text-6xl">
                  {String(index + 1).padStart(2, "0")}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
