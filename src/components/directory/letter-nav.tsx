import Link from "next/link";
import { getServerDictionary } from "@/lib/i18n/server";

const LETTERS = [
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
  "#",
];

/**
 * A–Z letter pills for the directory browse lists. The active letter
 * is the filled pill; "All" clears the letter. Extra query params
 * (a typed search, a system filter) ride along so switching letters
 * never loses them.
 */
export async function LetterNav({
  baseHref,
  letter,
  extraParams,
}: {
  baseHref: string;
  letter: string | null;
  extraParams?: Record<string, string>;
}) {
  const t = await getServerDictionary();
  const hrefFor = (value: string | null): string => {
    const params = new URLSearchParams(extraParams ?? {});
    if (value === null) {
      params.delete("letter");
    } else {
      params.set("letter", value);
    }
    params.delete("page");
    const query = params.toString();
    return query === "" ? baseHref : `${baseHref}?${query}`;
  };
  const pillClass = (active: boolean) =>
    active
      ? "shrink-0 rounded-full border border-brand-800 bg-gradient-to-b from-brand-600 to-brand-800 px-2.5 py-1 text-sm font-medium text-white shadow-md shadow-brand-900/25"
      : "shrink-0 rounded-full border border-brand-200 bg-white px-2.5 py-1 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950";

  return (
    <div className="-mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
      <Link href={hrefFor(null)} className={pillClass(letter === null)}>
        {t.directory.letterAll}
      </Link>
      {LETTERS.map((value) => (
        <Link
          key={value}
          href={hrefFor(value)}
          className={pillClass(letter === value)}
        >
          {value}
        </Link>
      ))}
    </div>
  );
}
