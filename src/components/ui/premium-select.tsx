"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * PremiumSelect — app-wide custom picker replacing every native
 * select element (owner, 2026-12-30). Drop-in: keep the same <option>
 * children, id, name, value/defaultValue, onChange and
 * react-hook-form register() spread. Tapping opens a bottom sheet
 * (centred on larger screens) with big touch rows, a check on the
 * chosen one, search for long lists and a chip grid for short
 * numeric lists (day/month/year). Light + dark.
 *
 * RHF note: register()'s ref lands on the trigger button. RHF sets
 * field values by writing ref.value directly (defaults, setValue,
 * reset), so the button gets a value accessor that mirrors writes
 * into the shown selection — the box can never lag the form value.
 */

type Option = { value: string; label: string; disabled?: boolean };

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
}

function optionsOf(children: ReactNode): Option[] {
  const out: Option[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      disabled?: boolean;
      children?: ReactNode;
    };
    if (child.type === "option") {
      out.push({
        value: props.value === undefined ? textOf(props.children) : String(props.value),
        label: textOf(props.children),
        disabled: props.disabled,
      });
    } else if (props.children) {
      out.push(...optionsOf(props.children));
    }
  });
  return out;
}

export type PremiumSelectProps = {
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  onBlur?: React.FocusEventHandler<HTMLSelectElement>;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  children?: ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  // react-hook-form register() ref (lands on the trigger button).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ref?: any;
};

export function PremiumSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  required,
  className,
  children,
  ref,
  ...aria
}: PremiumSelectProps) {
  const { locale } = useLanguage();
  const options = useMemo(() => optionsOf(children), [children]);
  const controlled = value !== undefined;
  const [internal, setInternal] = useState<string>(() =>
    defaultValue !== undefined
      ? String(defaultValue)
      : (options[0]?.value ?? ""),
  );
  const shown = controlled
    ? String(value)
    : options.some((o) => o.value === internal)
      ? internal
      : (options[0]?.value ?? internal);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const hiddenRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const attachRef = (el: HTMLButtonElement | null) => {
    buttonRef.current = el;
    if (el && !controlled && !Object.getOwnPropertyDescriptor(el, "value")) {
      let current = internal;
      Object.defineProperty(el, "value", {
        configurable: true,
        get: () => current,
        set: (v: string) => {
          current = String(v ?? "");
          setInternal(current);
        },
      });
    }
    if (typeof ref === "function") ref(el);
    else if (ref && typeof ref === "object") ref.current = el;
  };

  const pick = (option: Option, e?: React.MouseEvent) => {
    // Some callers wrap the field in a <label>: without this the
    // label would forward the option click to the trigger and
    // reopen the sheet right after picking.
    e?.preventDefault();
    if (option.disabled) return;
    setOpen(false);
    setQuery("");
    if (!controlled) setInternal(option.value);
    if (hiddenRef.current) hiddenRef.current.value = option.value;
    if (buttonRef.current) {
      // Bypass our accessor bookkeeping mismatch: set via accessor so
      // RHF reading ref.value sees the new value too.
      (buttonRef.current as unknown as { value: string }).value = option.value;
    }
    const event = {
      target: { name: name ?? "", value: option.value },
      currentTarget: { name: name ?? "", value: option.value },
    } as unknown as React.ChangeEvent<HTMLSelectElement>;
    onChange?.(event);
    buttonRef.current?.focus();
  };

  const selected = options.find((o) => o.value === shown);
  const filtered = query.trim()
    ? options.filter((o) =>
        o.label.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : options;
  const chipGrid =
    options.length > 8 && options.every((o) => o.label.trim().length <= 4);
  const title =
    aria["aria-label"] ?? (locale === "bn" ? "বেছে নিন" : "Choose");

  // Preserve layout hints from the old native class list (widths,
  // heights, margins); the premium surface itself is ours.
  const layoutClass = (className ?? "")
    .split(/\s+/)
    .filter((c) =>
      /^(w-|sm:w-|md:w-|lg:w-|max-w-|min-w-|flex-1|shrink|mt-|mb-|h-9|h-10|h-11|h-12)/.test(c),
    )
    .join(" ");

  return (
    <span className={cn("relative block min-w-0", layoutClass.includes("w-") ? "" : "w-full", layoutClass)}>
      <button
        ref={attachRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-label={aria["aria-label"]}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => { e.preventDefault(); if (!disabled) setOpen(true); }}
        onBlur={(e) =>
          onBlur?.(e as unknown as React.FocusEvent<HTMLSelectElement>)
        }
        className={cn(
          "flex h-12 w-full min-w-0 touch-manipulation items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white py-2 pl-3.5 pr-2 text-left text-[15px] font-medium text-slate-800 shadow-[0_10px_24px_-18px_rgb(10_43_67/0.5),inset_0_1px_0_rgb(255_255_255/0.9)] outline-none transition hover:border-teal-300 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:shadow-none dark:hover:border-teal-500/50",
          layoutClass.match(/\bh-(9|10|11|12)\b/)?.[0],
          aria["aria-invalid"] === true || aria["aria-invalid"] === "true"
            ? "border-destructive/60 dark:border-destructive/60"
            : "",
        )}
      >
        <span className={cn("min-w-0 truncate", !selected || selected.value === "" ? "text-slate-400 dark:text-slate-500" : "")}>
          {selected?.label ?? "—"}
        </span>
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-emerald-500 text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)]"
        >
          <ChevronDown className="size-4" />
        </span>
      </button>
      <input
        ref={hiddenRef}
        type="text"
        name={name}
        defaultValue={shown}
        required={required}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
        onChange={() => {}}
      />

      {open ? (
        <span className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            aria-label={locale === "bn" ? "বন্ধ করুন" : "Close"}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={(e) => { e.preventDefault(); setOpen(false); }}
          />
          <span
            role="listbox"
            aria-label={title}
            className="relative flex max-h-[85dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-[1.75rem] border border-slate-200/80 bg-white shadow-[0_-18px_50px_-12px_rgb(10_43_67/0.45)] dark:border-white/10 dark:bg-slate-900 sm:max-w-md sm:rounded-[1.75rem]"
          >
            <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-200 dark:bg-white/15 sm:hidden" />
            <span className="flex min-w-0 items-center justify-between gap-3 px-5 pb-2 pt-3">
              <span className="min-w-0 truncate text-base font-bold tracking-tight text-slate-800 dark:text-white">
                {title}
              </span>
              <button
                type="button"
                aria-label={locale === "bn" ? "বন্ধ করুন" : "Close"}
                onClick={(e) => { e.preventDefault(); setOpen(false); }}
                className="flex size-8 shrink-0 touch-manipulation items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </span>

            {options.length > 8 && !chipGrid ? (
              <span className="relative block px-4 pb-2">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-7 top-1/2 size-4 -translate-y-[calc(50%+4px)] text-slate-400"
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={locale === "bn" ? "খুঁজুন…" : "Search…"}
                  className="h-11 w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-[15px] font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
                />
              </span>
            ) : null}

            <span className="min-w-0 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
              {filtered.length === 0 ? (
                <span className="block px-2 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {locale === "bn" ? "কিছু পাওয়া যায়নি" : "Nothing found"}
                </span>
              ) : chipGrid ? (
                <span className="grid grid-cols-5 gap-2 p-1">
                  {filtered.map((option) => {
                    const isSel = option.value === shown;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={isSel}
                        disabled={option.disabled}
                        onClick={(e) => pick(option, e)}
                        className={cn(
                          "flex h-11 min-w-0 touch-manipulation items-center justify-center rounded-xl px-1 text-sm font-semibold transition disabled:opacity-40",
                          isSel
                            ? "bg-gradient-to-br from-[#0d3d56] to-teal-600 text-white shadow-[0_10px_20px_-10px_rgb(10_43_67/0.7)]"
                            : "bg-slate-100 text-slate-700 hover:bg-teal-50 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10",
                        )}
                      >
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </span>
              ) : (
                filtered.map((option) => {
                  const isSel = option.value === shown;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      disabled={option.disabled}
                      onClick={(e) => pick(option, e)}
                      className={cn(
                        "flex min-h-12 w-full min-w-0 touch-manipulation items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[15px] transition disabled:opacity-40",
                        isSel
                          ? "bg-gradient-to-br from-[#0d3d56] to-teal-600 font-bold text-white shadow-[0_12px_24px_-12px_rgb(10_43_67/0.8)]"
                          : "font-medium text-slate-700 hover:bg-teal-50 dark:text-slate-200 dark:hover:bg-white/5",
                      )}
                    >
                      <span className="min-w-0 truncate">{option.label}</span>
                      {isSel ? (
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-inset ring-white/40">
                          <Check className="size-3.5" aria-hidden="true" />
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </span>
          </span>
        </span>
      ) : null}
    </span>
  );
}
