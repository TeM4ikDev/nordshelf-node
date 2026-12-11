import type { Schemas } from "./api";

export type OrderStatus = Schemas["OrderResponseDto"]["status"];
export type OrderStage = Schemas["OrderResponseDto"]["stage"];

export const OrderStatuses = {
    PaymentPending: "payment_pending",
    Paid: "paid",
    Confirmed: "confirmed",
    Shipped: "shipped",
    Completed: "completed",
    Cancelled: "cancelled",
    PaymentFailed: "payment_failed",
} as const satisfies Record<string, OrderStatus>;

export const OrderStages = {
    Placed: "placed",
    Paid: "paid",
    Packing: "packing",
    Shipped: "shipped",
    InTransit: "in_transit",
    OutForDelivery: "out_for_delivery",
    Delivered: "delivered",
    Cancelled: "cancelled",
    PaymentFailed: "payment_failed",
} as const satisfies Record<string, OrderStage>;

export type IOrderHistoryEntry = Schemas["OrderHistoryResponseDto"];
export type IOrderItem = Schemas["OrderItemResponseDto"];
export type IOrder = Schemas["OrderResponseDto"];
export type IOrderList = Schemas["OrderListResponseDto"];

export interface ICreateOrderPayload {
    items: { productId: number; quantity: number }[];
}

export interface IOrderListFilter {
    page?: number;
    perPage?: number;
    status?: OrderStatus;
}
