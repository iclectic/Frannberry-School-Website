import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { pupilName } from '../common/pupil-name';
import { phaseRule } from '../school/phase-rules';
import { canReadNote, familySafeguardingError, recordNoteError } from './access';

const pupilInclude = {
  include: {
    user: { select: { firstName: true, lastName: true } },
    school: true,
    class: { include: { school: true } },
  },
} as const;

@Injectable()
export class SafeguardingService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private audit: AuditService,
  ) {}

  async list(userId: string, role: string) {
    const blocked = familySafeguardingError(role);
    if (blocked) throw new ForbiddenException(blocked);
    const notes = await this.prisma.safeguardingNote.findMany({
      include: { student: pupilInclude, recordedBy: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const head = role === Role.HEAD ? await this.prisma.headProfile.findUnique({ where: { userId } }) : null;
    const visible = notes.filter((note) => canReadNote(
      role,
      note.recordedById === userId,
      Boolean(head && head.schoolId === this.schoolId(note.student)),
    ));
    const pupils = await this.pupilsFor(userId, role);
    return {
      items: visible.map((note) => this.present(note)),
      pupils: role === Role.ADMIN ? [] : pupils,
    };
  }

  async create(userId: string, role: string, data: { studentId: string; body: string }) {
    const body = data.body?.trim();
    if (!body) throw new BadRequestException('Write the note.');
    const pupil = await this.loadPupil(data.studentId);
    const teaches = role === Role.TEACHER && pupil.classId ? await this.users.verifyTeacherOwnsClass(userId, pupil.classId) : false;
    const head = role === Role.HEAD ? await this.prisma.headProfile.findUnique({ where: { userId } }) : null;
    const error = recordNoteError(role, teaches, Boolean(head && head.schoolId === this.schoolId(pupil)));
    if (error) throw new ForbiddenException(error);
    const note = await this.prisma.safeguardingNote.create({
      data: { studentId: pupil.id, body, recordedById: userId },
      include: { student: pupilInclude, recordedBy: { select: { firstName: true, lastName: true } } },
    });
    await this.audit.log({ userId, action: 'CREATE', entity: 'SafeguardingNote', entityId: note.id, details: 'Recorded a safeguarding note.' });
    return this.present(note);
  }

  private async pupilsFor(userId: string, role: string) {
    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head) return [];
      const pupils = await this.prisma.studentProfile.findMany({
        where: { OR: [{ schoolId: head.schoolId }, { class: { schoolId: head.schoolId } }] },
        ...pupilInclude,
      });
      return pupils.map((pupil) => this.label(pupil));
    }
    if (role === Role.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
      if (!teacher) return [];
      const assignments = await this.prisma.classSubjectTeacher.findMany({ where: { teacherId: teacher.id }, select: { classId: true } });
      const pupils = await this.prisma.studentProfile.findMany({
        where: { classId: { in: assignments.map((assignment) => assignment.classId) } },
        ...pupilInclude,
      });
      return pupils.map((pupil) => this.label(pupil));
    }
    return [];
  }

  private async loadPupil(studentId: string) {
    const pupil = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, ...pupilInclude });
    if (!pupil) throw new NotFoundException('Pupil not found');
    return pupil;
  }

  private schoolId(pupil: { schoolId: string | null; class: { schoolId: string } | null }) {
    return pupil.class?.schoolId ?? pupil.schoolId;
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

  private present(note: {
    id: string;
    body: string;
    createdAt: Date;
    recordedBy: { firstName: string; lastName: string };
    student: { id: string; user?: { firstName?: string | null; lastName?: string | null } | null; firstName?: string; lastName?: string; school: { phase: string } | null; class: { school: { phase: string } } | null };
  }) {
    return { ...this.label(note.student), id: note.id, body: note.body, recordedAt: note.createdAt, recordedByName: `${note.recordedBy.firstName} ${note.recordedBy.lastName}`.trim() };
  }
}
