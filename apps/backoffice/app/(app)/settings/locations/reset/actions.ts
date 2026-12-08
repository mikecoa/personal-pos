"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/session";
import { fail, ok, str, type ActionState } from "@/lib/actions";

/** Delete every bill, refund, shift and cash in/out at one location (owner only, name typed to confirm). */
export async function resetSales(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, allLocations } = await requireOwner();
  const id = str(form, "location_id");
  if (!allLocations.some((l) => l.id === id)) return fail("Pick a location first.");
  const { error } = await supabase.rpc("reset_location_sales", { p_location: id, p_confirm: str(form, "confirm") });
  if (error) return fail(error);
  revalidatePath("/", "layout");          // dashboard, reports and shifts all change
  return ok();
}
