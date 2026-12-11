import { UserRole } from '@prisma/client';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { OrderEntity } from './entities/order.entity';

export const canViewAllOrders = (actor: AuthUser): boolean => actor.role === UserRole.ADMIN || actor.role === UserRole.ANALYST;

export const canViewOrder = (actor: AuthUser, order: OrderEntity): boolean => order.userId === actor.id || canViewAllOrders(actor);
