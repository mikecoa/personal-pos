"use client";
import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, ErrorNote } from "@/components/ui";
import { toast } from "@/components/controls";
import { useT } from "@/components/lang";
import { resetSales } from "./actions";

/** Type the location's name, then reset. The button stays off until the name matches. */
export function ResetForm({ locationId, locationName }: { locationId: string; locationName: string }) {
  const t = useT();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState(resetSales, undefined);
  const matches = typed.trim().toLowerCase() === locationName.trim().toLowerCase();

  useEffect(() => {
    if (state?.ok) { toast(t("Sales data reset")); setTyped(""); router.refresh(); }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!matches) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="hidden" name="location_id" value={locationId} />
      <label className="block">
        <span className="text-sm font-medium">{t("Type {name} to confirm", { name: locationName })}</span>
        <input name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false}
          aria-label={t("Location name")}
          className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-danger focus:ring-2 focus:ring-danger/20" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="danger" disabled={!matches || pending}
          className={matches ? "!bg-danger !text-white hover:!brightness-110" : ""}>
          {pending ? t("Deleting…") : t("Delete sales data at {name}", { name: locationName })}
        </Button>
        <ErrorNote message={state?.error} />
      </div>
    </form>
  );
}
