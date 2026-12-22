import Image from "next/image";
import Link from "next/link";
import {
  Baby,
  BookOpen,
  Brain,
  Bug,
  ChevronRight,
  Cross,
  Droplets,
  Eye,
  FileSpreadsheet,
  Heart,
  HeartPulse,
  Hospital,
  LayoutGrid,
  Mars,
  Pill,
  ShieldPlus,
  Sparkles,
  SprayCan,
  Stethoscope,
  Syringe,
  Venus,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { HubLinkCard } from "@/components/layout/hub-link-card";
import { DismissWelcomeButton } from "@/components/setup/dismiss-welcome-button";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { SHELVES, SHELF_LABEL_KEYS, type ShelfId } from "@/lib/shelf-setup";

const SHELF_ICONS: Record<ShelfId, LucideIcon> = {
  "pain-fever": Pill,
  antibiotics: Bug,
  "malaria-parasites": ShieldPlus,
  stomach: Stethoscope,
  "cough-allergy": Sparkles,
  asthma: Wind,
  "heart-bp": HeartPulse,
  "diabetes-hormones": Syringe,
  "brain-mental": Brain,
  "womens-health": Venus,
  "mens-health": Mars,
  skin: Droplets,
  "eye-ear": Eye,
  "mouth-dental": Cross,
  vitamins: LayoutGrid,
  "baby-mother": Baby,
  "personal-care": SprayCan,
  "sexual-health": Heart,
  "first-aid": Cross,
  hospital: Hospital,
};

/**
 * Welcome setup (owner, 2026-12-18: whole page professional):
 * compact brand header with one short line, the four choices as
 * hub rows — catalogue featured as the recommended one, "look
 * around" secondary — then the shelf grid: uniform cards, icon
 * tint square, name, count. No description paragraphs.
 */
export function SetupWelcome({ s }: { s: Dictionary["welcomeSetup"] }) {
  return (
    <div className="min-w-0">
      <header className="mb-5 flex items-center gap-4 rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-background to-brand-50/50 p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25),0_2px_8px_-2px_rgb(10_43_67/0.12)] dark:border-brand-900">
        <Image
          src="/flexpharma-mark.png"
          alt=""
          width={48}
          height={48}
          className="size-12 max-w-none shrink-0 object-contain"
        />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {s.title}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{s.subtitle}</p>
        </div>
      </header>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <HubLinkCard
          href="/medicines/catalog"
          icon={BookOpen}
          title={s.catalogueTitle}
          value={s.catalogueBadge}
          variant="featured"
          className="sm:col-span-2"
        />
        <HubLinkCard href="#shelves" icon={LayoutGrid} title={s.shelfTitle} />
        <HubLinkCard
          href="/medicines/import"
          icon={FileSpreadsheet}
          title={s.excelTitle}
        />
        <DismissWelcomeButton />
      </div>

      <div
        id="shelves"
        className="mt-8 flex scroll-mt-24 flex-wrap items-center gap-2.5"
      >
        <h2 className="text-lg font-semibold tracking-tight">
          {s.shelvesTitle}
        </h2>
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium tabular-nums text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          {s.shelvesTotal.replace("{n}", String(SHELVES.length))}
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {SHELVES.map((shelf) => {
          const Icon = SHELF_ICONS[shelf.id];
          const labels = s.shelves[SHELF_LABEL_KEYS[shelf.id]];
          return (
            <Link
              key={shelf.id}
              href={`/setup/${shelf.id}`}
              className="group flex h-full min-h-28 min-w-0 flex-col gap-2 rounded-2xl border border-brand-100 bg-gradient-to-b from-background via-background to-brand-50/25 p-3.5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25),0_2px_8px_-2px_rgb(10_43_67/0.12)] outline-none transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg active:translate-y-0 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 dark:border-brand-900"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <ChevronRight
                  className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
              <span className="block flex-1 break-words text-[15px] font-medium leading-snug">
                {labels.name}
              </span>
              <span className="block text-xs tabular-nums text-muted-foreground">
                {s.shelfCount.replace("{n}", String(shelf.items.length))}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
