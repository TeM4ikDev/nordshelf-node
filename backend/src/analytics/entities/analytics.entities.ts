export interface OrderFunnel {
  created: number;
  paid: number;
  completed: number;
  cancelled: number;
  paymentFailed: number;
  refunded: number;
}

export interface RevenueRow {
  period: string;
  currency: string;
  paidOrders: number;
  totalMinor: number;
  refundedOrders: number;
  refundedMinor: number;
}

export interface StageCount {
  period: string;
  stage: string;
  count: number;
}

export interface DeliverySpeed {
  shippedOrders: number;
  hoursToShip: number | null;
  deliveredOrders: number;
  hoursToDeliver: number | null;
}

export interface CountByPeriod {
  period: string;
  count: number;
}

export interface SearchCountByPeriod {
  period: string;
  searches: number;
  withoutResults: number;
}

export interface QueryStat {
  query: string;
  searches: number;
  averageResults: number;
}

export interface TopProduct {
  productId: number;
  name: string;
  currency: string;
  units: number;
  revenueMinor: number;
}

export interface RunningOutProduct {
  productId: number;
  name: string;
  available: number;
  soldLastDays: number;
  daysLeft: number;
}
