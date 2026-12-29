import { UpcomingDeliveriesWidget, UpcomingPaymentsWidget } from "@/components/dashboard/widgets/countdown-widgets";
import { OutstandingBalanceWidget } from "@/components/dashboard/widgets/outstanding-balance-widget";
import { TotalRevenueWidget } from "@/components/dashboard/widgets/total-revenue-widget";
import { RevenueFlowWidget } from "@/components/dashboard/widgets/revenue-flow-widget";
import { MonthlyOverviewWidget } from "@/components/dashboard/widgets/monthly-overview-widget";
import { TopExpensesWidget } from "@/components/dashboard/widgets/top-expenses-widget";
import { NeedsMeWidget } from "@/components/dashboard/widgets/needs-me-widget";
import { SalesOpportunitiesWidget } from "@/components/dashboard/widgets/sales-opportunities-widget";
import { ProfitOverviewWidget } from "@/components/dashboard/widgets/profit-overview-widget";
import { MyTargetsWidget, TodaysWorkWidget, PipelineValueWidget, WonThisMonthWidget, TargetsAtRiskWidget, OverdueTasksWidget } from "@/components/dashboard/widgets/targets-widgets";
import { FlowPipelineWidget, FlowRecentWidget, FlowOverdueWidget, FlowPendingPaymentsWidget, FlowNeedsAttentionWidget, FlowDuesWidget } from "@/components/dashboard/widgets/flow-widgets";
import { TopSellingItemsWidget } from "@/components/dashboard/widgets/top-selling-items-widget";
import { InventoryAgingWidget } from "@/components/dashboard/widgets/inventory-aging-widget";
import {
  SalesDuesWidget,
  TotalReceivableWidget,
  InventoryValueWidget,
  LowStockItemsWidget,
  PurchasesPayableWidget,
  ManufacturingActiveWidget,
  ManufacturingCostWidget,
} from "@/components/dashboard/widgets/kpi-widgets";

/** Maps a builtin widget key to its render component — the single source of truth the dashboard grid renders from. */
export const WIDGET_COMPONENTS: Record<string, React.ComponentType> = {
  "upcoming-deliveries": UpcomingDeliveriesWidget,
  "upcoming-payments-countdown": UpcomingPaymentsWidget,
  "outstanding-balance": OutstandingBalanceWidget,
  "total-revenue": TotalRevenueWidget,
  "stitching-dues": FlowDuesWidget,
  "sales-dues": SalesDuesWidget,
  "total-receivable": TotalReceivableWidget,
  "inventory-value": InventoryValueWidget,
  "low-stock-items": LowStockItemsWidget,
  "purchases-payable": PurchasesPayableWidget,
  "manufacturing-active": ManufacturingActiveWidget,
  "manufacturing-cost": ManufacturingCostWidget,
  "revenue-flow": RevenueFlowWidget,
  pipeline: FlowPipelineWidget,
  "monthly-overview": MonthlyOverviewWidget,
  "top-expenses": TopExpensesWidget,
  "pending-payments": FlowPendingPaymentsWidget,
  "needs-me": NeedsMeWidget,
  "needs-attention": FlowNeedsAttentionWidget,
  "recent-orders": FlowRecentWidget,
  "sales-opportunities": SalesOpportunitiesWidget,
  "profit-overview": ProfitOverviewWidget,
  "overdue-orders": FlowOverdueWidget,
  "my-targets": MyTargetsWidget,
  "todays-work": TodaysWorkWidget,
  "pipeline-value": PipelineValueWidget,
  "won-this-month": WonThisMonthWidget,
  "targets-at-risk": TargetsAtRiskWidget,
  "overdue-tasks": OverdueTasksWidget,
  "top-selling-items": TopSellingItemsWidget,
  "inventory-aging": InventoryAgingWidget,
};
