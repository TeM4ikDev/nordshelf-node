import { Prisma } from '@prisma/client';

export const ORDER_INCLUDE = {
  items: { orderBy: { id: 'asc' as const } },
  history: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] },
};

export type OrderEntity = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;
