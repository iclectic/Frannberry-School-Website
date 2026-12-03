import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from '@prisma/client';
import { AUDIT_GENESIS, auditDigest, verifyChain, type AuditChainRow } from './chain';

interface AuditLogInput {
  userId: string;
  action: AuditAction | string;
  entity: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(input: AuditLogInput) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(42012)`;
      const previous = await this.sealUnsealed(tx);
      const entry: AuditChainRow = {
        id: randomUUID(),
        userId: input.userId,
        action: String(input.action),
        entity: input.entity,
        entityId: input.entityId,
        details: input.details,
        ipAddress: input.ipAddress,
        createdAt: new Date(),
      };
      const chainHash = auditDigest(previous, entry);
      return tx.auditLog.create({
        data: {
          id: entry.id,
          userId: entry.userId,
          action: entry.action as AuditAction,
          entity: entry.entity,
          entityId: entry.entityId,
          details: entry.details,
          ipAddress: entry.ipAddress,
          createdAt: entry.createdAt,
          previousHash: previous,
          chainHash,
        },
      });
    });
  }

  async verify() {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(42012)`;
      await this.sealUnsealed(tx);
    });
    const rows = await this.prisma.auditLog.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    const result = verifyChain(rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      details: row.details,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt,
      previousHash: row.previousHash,
      chainHash: row.chainHash,
    })));
    return { ...result, checked: rows.length };
  }

  private async sealUnsealed(tx: { auditLog: PrismaService['auditLog']; $executeRaw: PrismaService['$executeRaw'] }) {
    const rows = await tx.auditLog.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    let previous = AUDIT_GENESIS;
    for (const row of rows) {
      if (row.chainHash) {
        previous = row.chainHash;
        continue;
      }
      const chainHash = auditDigest(previous, row);
      await tx.auditLog.update({ where: { id: row.id }, data: { previousHash: previous, chainHash } });
      previous = chainHash;
    }
    return previous;
  }

  async getLogsForUser(userId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where: { userId } }),
    ]);
    return { logs, total, page, limit };
  }

  async getAllLogs(page = 1, limit = 50, filters?: { action?: string; entity?: string; userId?: string }) {
    const where: any = {};
    if (filters?.action) where.action = filters.action;
    if (filters?.entity) where.entity = filters.entity;
    if (filters?.userId) where.userId = filters.userId;

    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { firstName: true, lastName: true, email: true, role: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { logs, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getLogsForEntity(entity: string, entityId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { entity, entityId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      }),
      this.prisma.auditLog.count({ where: { entity, entityId } }),
    ]);
    return { logs, total, page, limit };
  }
}
