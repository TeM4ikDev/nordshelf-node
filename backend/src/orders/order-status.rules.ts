import { OrderStage, OrderStatus } from '@prisma/client';

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.payment_pending]: [OrderStatus.confirmed, OrderStatus.cancelled, OrderStatus.payment_failed],
  [OrderStatus.paid]: [OrderStatus.confirmed],
  [OrderStatus.confirmed]: [OrderStatus.shipped, OrderStatus.cancelled],
  [OrderStatus.shipped]: [OrderStatus.completed],
  [OrderStatus.completed]: [],
  [OrderStatus.cancelled]: [],
  [OrderStatus.payment_failed]: [],
};

const NEXT_STAGE: Partial<Record<OrderStage, OrderStage>> = {
  [OrderStage.paid]: OrderStage.packing,
  [OrderStage.packing]: OrderStage.shipped,
  [OrderStage.shipped]: OrderStage.in_transit,
  [OrderStage.in_transit]: OrderStage.out_for_delivery,
  [OrderStage.out_for_delivery]: OrderStage.delivered,
};

const STATUS_AFTER_STAGE: Partial<Record<OrderStage, OrderStatus>> = {
  [OrderStage.shipped]: OrderStatus.shipped,
  [OrderStage.delivered]: OrderStatus.completed,
};

const PAID_STATUSES: OrderStatus[] = [OrderStatus.paid, OrderStatus.confirmed, OrderStatus.shipped, OrderStatus.completed];

export const canTransition = (from: OrderStatus, to: OrderStatus): boolean => TRANSITIONS[from].includes(to);
export const nextDeliveryStage = (stage: OrderStage): OrderStage | null => NEXT_STAGE[stage] ?? null;
export const statusAfterStage = (stage: OrderStage): OrderStatus | null => STATUS_AFTER_STAGE[stage] ?? null;
export const isPaidStatus = (status: OrderStatus): boolean => PAID_STATUSES.includes(status);
export const isAwaitingPayment = (status: OrderStatus): boolean => status === OrderStatus.payment_pending;
export const isClosedStatus = (status: OrderStatus): boolean => status === OrderStatus.cancelled || status === OrderStatus.payment_failed;
export const isDeliverable = (status: OrderStatus): boolean => status === OrderStatus.confirmed || status === OrderStatus.shipped;
