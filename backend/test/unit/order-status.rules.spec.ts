import { OrderStage, OrderStatus } from '@prisma/client';
import { canTransition, isDeliverable, isPaidStatus, nextDeliveryStage, statusAfterStage } from '@/orders/order-status.rules';

describe('order status rules', () => {
  it('allows only the documented status transitions', () => {
    expect(canTransition(OrderStatus.payment_pending, OrderStatus.confirmed)).toBe(true);
    expect(canTransition(OrderStatus.payment_pending, OrderStatus.cancelled)).toBe(true);
    expect(canTransition(OrderStatus.confirmed, OrderStatus.cancelled)).toBe(true);
    expect(canTransition(OrderStatus.shipped, OrderStatus.cancelled)).toBe(false);
    expect(canTransition(OrderStatus.completed, OrderStatus.cancelled)).toBe(false);
    expect(canTransition(OrderStatus.cancelled, OrderStatus.confirmed)).toBe(false);
  });

  it('walks the delivery stages in order and stops at delivered', () => {
    const path: OrderStage[] = [];
    for (let stage: OrderStage | null = OrderStage.paid; stage !== null; stage = nextDeliveryStage(stage)) {
      path.push(stage);
    }
    expect(path).toEqual(['paid', 'packing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered']);
    expect(nextDeliveryStage(OrderStage.placed)).toBeNull();
    expect(nextDeliveryStage(OrderStage.cancelled)).toBeNull();
  });

  it('changes the order status only when it ships or arrives', () => {
    expect(statusAfterStage(OrderStage.shipped)).toBe(OrderStatus.shipped);
    expect(statusAfterStage(OrderStage.delivered)).toBe(OrderStatus.completed);
    expect(statusAfterStage(OrderStage.packing)).toBeNull();
  });

  it('knows which statuses are paid and deliverable', () => {
    expect(isPaidStatus(OrderStatus.confirmed)).toBe(true);
    expect(isPaidStatus(OrderStatus.payment_pending)).toBe(false);
    expect(isDeliverable(OrderStatus.confirmed)).toBe(true);
    expect(isDeliverable(OrderStatus.completed)).toBe(false);
  });
});
