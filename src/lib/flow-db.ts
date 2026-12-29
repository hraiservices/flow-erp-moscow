import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";

/** Untyped handles for the Business Flow tables, which are not in the generated database types.
 *  Server use only — the service client bypasses RLS, so every caller must authorize first. */
export function flowServiceDb(): SupabaseClient | null {
  return createServiceClient() as unknown as SupabaseClient | null;
}
