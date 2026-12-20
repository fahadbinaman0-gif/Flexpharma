import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  defaultPlanPrices,
  mergePlanPrices,
  type PlanPrices,
} from "@/lib/subscriptions/plans";

/**
 * Current plan prices from platform_settings (migration 0049),
 * read through the public get_plan_prices() RPC so the landing and
 * pricing pages can show them signed-out. Any failure — RPC not
 * applied yet, row missing, bad value — falls back to the PLANS
 * prices, so every surface stays correct pre-migration.
 */
export async function getPlanPrices(): Promise<PlanPrices> {
  if (!isSupabaseConfigured()) return defaultPlanPrices();
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_plan_prices");
    if (error || !data) return defaultPlanPrices();
    return mergePlanPrices(data);
  } catch {
    return defaultPlanPrices();
  }
}
