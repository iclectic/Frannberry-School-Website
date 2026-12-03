import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { pupilName } from '../common/pupil-name';
import { phaseRule } from '../school/phase-rules';
import { canViewCollection, manageCollectionError } from './access';

const pupilInclude = {
  include: {
    user: { select: { firstName: true, lastName: true } },
    school: true,
    class: { include: { school: true } },
  },
} as const;

@Injectable()
export class CollectionService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private audit: AuditService,
  ) {}

  async list(userId: string, role: string) {
    if (role === Role.STUDENT || role === Role.STAFF) throw new ForbiddenException('Pupils do not manage who collects them.');
    const rows = await this.prisma.collectionPermission.findMany({
      include: { student: pupilInclude },
      orderBy: { createdAt: 'desc' },
    });
    const visible = [];
    for (const row of rows) {
      if (await this.viewerCanSee(userId, role, row.student)) visible.push(this.present(row));
    }
    const pupils = role === Role.PARENT ? await this.childrenOf(userId) : [];
    return { items: visible, pupils };
  }

  async create(userId: string, role: string, data: { studentId: string; adultName: string; relationship: string; phone?: string }) {
    const adultName = data.adultName?.trim();
    const relationship = data.relationship?.trim();
    if (!adultName || !relationship) throw new BadRequestException('Name the adult and how they know the child.');
    const pupil = await this.loadPupil(data.studentId);
    const parentOfChild = role === Role.PARENT && await this.users.verifyParentOwnsStudent(userId, pupil.id);
    const error = manageCollectionError(role, parentOfChild);
    if (error) throw new ForbiddenException(error);
    const row = await this.prisma.collectionPermission.create({
      data: { studentId: pupil.id, adultName, relationship, phone: data.phone?.trim() || null, addedById: userId },
      include: { student: pupilInclude },
    });
    await this.audit.log({ userId, action: 'CREATE', entity: 'CollectionPermission', entityId: row.id, details: 'Added a person who may collect a pupil.' });
    return this.present(row);
  }

  async remove(userId: string, role: string, id: string) {
    const row = await this.prisma.collectionPermission.findUnique({ where: { id }, include: { student: pupilInclude } });
    if (!row) throw new NotFoundException('Collection permission not found');
    const parentOfChild = role === Role.PARENT && await this.users.verifyParentOwnsStudent(userId, row.studentId);
    const error = manageCollectionError(role, parentOfChild);
    if (error) throw new ForbiddenException(error);
    await this.prisma.collectionPermission.delete({ where: { id } });
    await this.audit.log({ userId, action: 'DELETE', entity: 'CollectionPermission', entityId: id, details: 'Removed a person who may collect a pupil.' });
    return { removed: true };
  }

  private async viewerCanSee(userId: string, role: string, pupil: { id: string; classId: string | null; schoolId: string | null; class: { schoolId: string } | null }) {
    if (role === Role.ADMIN) return true;
    if (role === Role.PARENT) return this.users.verifyParentOwnsStudent(userId, pupil.id);
    if (role === Role.TEACHER) return Boolean(pupil.classId && await this.users.verifyTeacherOwnsClass(userId, pupil.classId));
    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      return Boolean(head && head.schoolId === (pupil.class?.schoolId ?? pupil.schoolId));
    }
    return canViewCollection(role, false, false, false);
  }

  private async childrenOf(userId: string) {
    const parent = await this.prisma.parentProfile.findUnique({
      where: { userId },
      include: { childLinks: { include: { student: pupilInclude } } },
    });
    return (parent?.childLinks ?? []).map((link) => this.label(link.student));
  }

  private async loadPupil(studentId: string) {
    const pupil = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, ...pupilInclude });
    if (!pupil) throw new NotFoundException('Pupil not found');
    return pupil;
  }

  private label(pupil: { id: string; user?: { firstName?: string | null; lastName?: string | null } | null; firstName?: string; lastName?: string; school: { phase: string } | null; class: { school: { phase: string } } | null }) {
    const name = pupilName(pupil as any);
    const phase = pupil.class?.school?.phase ?? pupil.school?.phase ?? null;
    return {
      pupilId: pupil.id,
      pupilName: `${name.firstName} ${name.lastName}`.trim(),
      schoolName: phaseRule(phase ?? '')?.name ?? null,
      phase,
    };
  }

  private present(row: {
    id: string;
    adultName: string;
    relationship: string;
    phone: string | null;
    student: { id: string; user?: { firstName?: string | null; lastName?: string | null } | null; firstName?: string; lastName?: string; school: { phase: string } | null; class: { school: { phase: string } } | null };
  }) {
    return { ...this.label(row.student), id: row.id, adultName: row.adultName, relationship: row.relationship, phone: row.phone };
  }
}
