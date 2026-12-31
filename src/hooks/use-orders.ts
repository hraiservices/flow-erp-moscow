"use client";

import { useMemo } from "react";
import { useBusinessFlows, useFlowItems } from "@/hooks/use-business-flows";
import { flowItemsToOrders } from "@/lib/flow-compat";
import type { Order } from "@/lib/types";

/** The owner's Business Flow items in the older `Order` shape — see src/lib/flow-compat.ts.
 *  Every report and widget that used to read the orders table now reads live flow data through this. */
export function useOrders(enabled = true) {
  const flows = useBusinessFlows(enabled);
  const items = useFlowItems(enabled);
  const data = useMemo<Order[] | undefined>(() => (flows.data && items.data ? flowItemsToOrders(items.data, flows.data) : undefined), [flows.data, items.data]);
  return {
    data,
    isLoading: flows.isLoading || items.isLoading,
    isPending: flows.isPending || items.isPending,
    isError: flows.isError || items.isError,
    error: flows.error ?? items.error,
    refetch: async () => {
      await Promise.all([flows.refetch(), items.refetch()]);
    },
  };
}
