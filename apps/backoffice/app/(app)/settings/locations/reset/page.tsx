import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { getPrefs, getT } from "@/lib/prefs";
import { dateLocale } from "@/lib/i18n";
import { ResetForm } from "./reset-form";

type Preview = { completed: number; open: number; cancelled: number; refunds: number; shifts: number; open_shifts: number; reset_at: string | null };

/** Owner only: delete one location's sales data, e.g. test sales before going live. */
export default async function ResetSalesPage({ searchParams }: { searchParams: Promise<{ loc?: string }> }) {
  const t = await getT();
  const { lang } = await getPrefs();
  const { supabase, allLocations, location: current } = await requireOwner();
  const { loc } = await searchParams;
  const location = allLocations.find((l) => l.id === (loc ?? current?.id));
  if (!location) notFound();
  const { data, error } = await supabase.rpc("sales_reset_preview", { p_location: location.id });
  if (error) throw error;
  const p = data as unknown as Preview;
  const when = (iso: string) => new Intl.DateTimeFormat(dateLocale(lang), { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(iso));
  const rows: [string, number][] = [
    [t("Completed sales"), p.completed],
    [t("Open bills"), p.open],
    [t("Cancelled bills"), p.cancelled],
    [t("Refunds"), p.refunds],
    [t("Shifts"), p.shifts],
  ];
  const nothing = rows.every(([, n]) => n === 0);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/settings/locations?edit=${location.id}`} className="text-sm text-ink-2 hover:text-ink">← {t("Locations")}</Link>
      <PageHeader title={t("Reset sales data")}
        description={<>{t("Delete every sale, bill and shift at")} <b>{location.name}</b>, {t("for example the test sales made before going live.")}</>} />

      <div className="space-y-6">
        <Card title={t("What will be deleted")}>
          <dl className="divide-y divide-line">
            {rows.map(([label, n]) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <dt>{label}</dt><dd className="font-semibold tabular-nums">{n.toLocaleString(dateLocale(lang))}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-ink-2">
            {t("Also every item void, payment and cash in / cash out. Reports for this location start from zero.")}
            {p.open_shifts > 0 && <> {t("The open shift is closed and removed; the tablet starts a new one.")}</>}
          </p>
        </Card>

        <Card title={t("What stays")}>
          <p className="text-sm text-ink-2">
            {t("The menu and stock levels, staff and PINs, tables, customers, discounts, payment methods, tablets and settings. Other locations are not touched.")}
          </p>
          <p className="mt-2 text-sm text-ink-2">
            {t("Tablets at this location delete their own copies within seconds of their next sync, and their receipt numbers start again at 000001.")}
          </p>
        </Card>

        <section className="rounded-2xl border border-danger/40 bg-danger/5 p-6">
          <h2 className="text-[17px] font-semibold text-danger">{t("This cannot be undone")}</h2>
          <p className="mt-0.5 mb-4 text-sm text-ink-2">
            {nothing ? t("There is no sales data here right now. Resetting again only restarts the receipt numbers.")
              : t("Take a backup first if you might need these records later.")}
            {p.reset_at && <> {t("Last reset: {when}.", { when: when(p.reset_at) })}</>}
          </p>
          <ResetForm locationId={location.id} locationName={location.name} />
        </section>
      </div>
    </div>
  );
}
