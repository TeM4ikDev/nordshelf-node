import { Transaction } from '@nestjs-cls/transactional';
import { TransactionalAdapterPrisma } from '@nestjs-cls/transactional-adapter-prisma';
import { PrismaService } from './prisma.service';

export type Tx = Transaction<TransactionalAdapterPrisma<PrismaService>>;

export const TRANSACTION_TIMEOUT_MS = 15_000;
