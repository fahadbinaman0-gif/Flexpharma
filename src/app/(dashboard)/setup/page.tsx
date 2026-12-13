import Link from "next/link";
import { connection } from "next/server";
import {
  Baby,
  BookOpen,
  Brain,
  Bug,
  Cross,
  Droplets,
  Eye,
  FileSpreadsheet,
  Heart,
  HeartPulse,
  Hospital,
  LayoutGrid,
  Pill,
  ShieldPlus,
  Sparkles,
  SprayCan,
  Stethoscope,
  Syringe,
  Venus,
  Mars,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { DismissWelcomeButton } from "@/components/setup/dismiss-welcome-button";
import { getServerDictionary } from "@/lib/i18n/server";
import { SHELVES, SHELF_LABEL_KEYS, type ShelfId } from "@/lib/shelf-setup";
import { canUseShelfSetup } from "@/lib/server/shelf-setup";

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
 * Welcome setup: how would you like to add your products?
 * Catalogue (the existing DGDA catalogue quick-add), shelf by
 * shelf (below), Excel import, or look around first (dismisses
 * the dashboard banner). Needs BOTH the Medicines and Inventory
 * module switches and an Owner/Manager role, like the import;
 * the actions re-check all of it.
 */
export default async function SetupPage() {
  await connection();
  const t = await getServerDictionary();
  const s = t.welcomeSetup;
  const allowed = await canUseShelfSetup();

  if (!allowed) {
    return (
      <div className="min-w-0">
        <PageHeader title={s.title} description={s.description} />
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.forbidden}
          </CardContent>
        </Card>
      </div>
    );
  }

  const choiceClass =
    "flex min-w-0 items-start gap-3 rounded-2xl border bg-card p-4 shadow-sm transition hover:border-brand-300 dark:hover:border-brand-800";
  const iconClass =
    "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300";

  return (
    <div className="min-w-0">
      <PageHeader title={s.title} description={s.description} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/medicines/catalog" className={choiceClass}>
          <span className={iconClass}>
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              {s.catalogueTitle}
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                {s.catalogueBadge}
              </span>
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              {s.catalogueHint}
            </span>
          </span>
        </Link>
        <Link href="#shelves" className={choiceClass}>
          <span className={iconClass}>
            <LayoutGrid className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">
              {s.shelfTitle}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              {s.shelfHint}
            </span>
          </span>
        </Link>
        <Link href="/medicines/import" className={choiceClass}>
          <span className={iconClass}>
            <FileSpreadsheet className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">
              {s.excelTitle}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              {s.excelHint}
            </span>
          </span>
        </Link>
        <DismissWelcomeButton />
      </div>

      <h2 id="shelves" className="mt-8 text-lg font-semibold tracking-tight">
        {s.shelvesTitle}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {s.shelvesHint}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
        {SHELVES.map((shelf) => {
          const Icon = SHELF_ICONS[shelf.id];
          const labels = s.shelves[SHELF_LABEL_KEYS[shelf.id]];
          return (
            <Link
              key={shelf.id}
              href={`/setup/${shelf.id}`}
              className="flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-4 shadow-sm transition hover:border-brand-300 dark:hover:border-brand-800"
            >
              <span className={iconClass}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="block text-sm font-semibold leading-snug">
                {labels.name}
              </span>
              <span className="block text-xs text-muted-foreground">
                {s.shelfCount.replace("{n}", String(shelf.items.length))}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
