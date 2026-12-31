import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { upcomingOccasions, type Occasion } from "@/lib/occasions";
import { addDaysIso } from "@/lib/work-tasks";

/** Customers with a birthday or anniversary in the next 7 days. */
export function useUpcomingOccasions(today: string, enabled: boolean) {
  return useQuery({
    queryKey: ["customer-occasions", today],
    enabled: enabled && !!today,
    queryFn: async (): Promise<Occasion[]> => {
      const supabase = createClient();
      const { data, error } = await supabase.from("customers").select("name, mobile, dob, anniversary").or("dob.not.is.null,anniversary.not.is.null").limit(3000);
      if (error || !data) return [];
      return upcomingOccasions(data, today, 7);
    },
    staleTime: 60 * 60_000,
  });
}

/** Items that moved into a final stage in the 2–10 days before `today` (by due date), newest first. */
async function recentlyFinished(today: string): Promise<{ id: string; name: string; mobile: string; delivery_date: string }[]> {
  const db = createClient() as unknown as SupabaseClient;
  const [items, stages] = await Promise.all([
    db.from("flow_items").select("number, title, customer_name, customer_mobile, stage_id, due_date").gte("due_date", addDaysIso(today, -10)).lte("due_date", addDaysIso(today, -2)).order("due_date", { ascending: false }).limit(200),
    db.from("flow_stages").select("id, is_final"),
  ]);
  if (items.error || !items.data) return [];
  const finals = new Set<string>(((stages.data ?? []) as { id: string; is_final: boolean }[]).filter((s) => s.is_final).map((s) => s.id));
  return (items.data as { number: string; title: string; customer_name: string; customer_mobile: string; stage_id: string; due_date: string }[])
    .filter((i) => finals.has(i.stage_id) && i.customer_mobile)
    .slice(0, 60)
    .map((i) => ({ id: i.number, name: i.customer_name || i.title, mobile: i.customer_mobile, delivery_date: i.due_date }));
}

export interface ReviewCandidate {
  id: string;
  name: string;
  mobile: string;
  deliveryDate: string;
}

/** Orders delivered 2–10 days ago — a good moment to ask for a review. */
export function useReviewCandidates(today: string, enabled: boolean) {
  return useQuery({
    queryKey: ["review-candidates", today],
    enabled: enabled && !!today,
    queryFn: async (): Promise<ReviewCandidate[]> => {
      const data = await recentlyFinished(today);
      // One ask per customer, even if they had several orders.
      const seen = new Set<string>();
      return data.filter((o) => (seen.has(o.mobile) ? false : (seen.add(o.mobile), true))).map((o) => ({ id: o.id, name: o.name, mobile: o.mobile, deliveryDate: o.delivery_date }));
    },
    staleTime: 30 * 60_000,
  });
}

export interface ReferralCandidate {
  id: string;
  name: string;
  mobile: string;
  deliveryDate: string;
}

/** Same delivered-2-10-days-ago window as review candidates — a happy, recently-delivered
 *  customer is also the right moment to nudge them to refer a friend. */
export function useReferralCandidates(today: string, enabled: boolean) {
  return useQuery({
    queryKey: ["referral-candidates", today],
    enabled: enabled && !!today,
    queryFn: async (): Promise<ReferralCandidate[]> => {
      const data = await recentlyFinished(today);
      const seen = new Set<string>();
      return data.filter((o) => (seen.has(o.mobile) ? false : (seen.add(o.mobile), true))).map((o) => ({ id: o.id, name: o.name, mobile: o.mobile, deliveryDate: o.delivery_date }));
    },
    staleTime: 30 * 60_000,
  });
}
