"use client";

import { useOrders } from "@/hooks/use-orders";

/** Same data as useOrders() — kept as its own name because many callers import it.
 *  `enabled=false` holds the fetch off (used by the topbar search until someone types). */
export function useOrdersLight(enabled = true) {
  return useOrders(enabled);
}
