import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { pupilName } from '../common/pupil-name';
import { pupilCanLogin } from '../school/phase-rules';
import { compareSchoolPhase } from '../fees/bill';
import { buildComparison, buildTrends, progressAccessError, rowsForViewer, ScorePoint } from './progress';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async pupilsForViewer(userId: string, role: Role) {
    if (role === Role.PARENT) {
      const parent = await this.prisma.parentProfile.findUnique({
        where: { userId },
        include: {
          childLinks: {
            include: {
              student: { include: { user: { select: { firstName: true, lastName: true } }, school: true } },
            },
          },
        },
      });
      return this.presentPupils((parent?.childLinks ?? []).map((link) => link.student));
    }

    if (role === Role.STUDENT) {
      const pupil = await this.prisma.studentProfile.findUnique({
        where: { userId },
        include: { user: { select: { firstName: true, lastName: true } }, school: true },
      });
      return pupil ? this.presentPupils([pupil]) : [];
    }

    if (role === Role.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({
        where: { userId },
        include: {
          classSubjects: {
            include: {
              class: {
                include: {
                  students: { include: { user: { select: { firstName: true, lastName: true } }, school: true } },
                },
              },
            },
          },
        },
      });
      const pupils = (teacher?.classSubjects ?? []).flatMap((row) => row.class.students);
      return this.presentPupils(pupils);
    }

    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head) return [];
      const pupils = await this.prisma.studentProfile.findMany({
        where: { schoolId: head.schoolId },
        include: { user: { select: { firstName: true, lastName: true } }, school: true },
      });
      return this.presentPupils(pupils);
    }

    if (role === Role.ADMIN) {
      const pupils = await this.prisma.studentProfile.findMany({
        include: { user: { select: { firstName: true, lastName: true } }, school: true },
      });
      return this.presentPupils(pupils);
    }

    return [];
  }

  async myProgress(userId: string, role: Role) {
    const pupil = await this.prisma.studentProfile.findUnique({ where: { userId } });
    if (!pupil) return { kind: 'scores', pupil: null, trends: [], comparison: [], includesUnreleased: false };
    return this.progressFor(userId, role, pupil.id);
  }

  async progressFor(userId: string, role: string, studentId: string) {
    const pupil = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: { select: { id: true, firstName: true, lastName: true } },
        school: true,
        parentLinks: { include: { parent: { select: { userId: true } } } },
      },
    });
    if (!pupil) throw new NotFoundException('Pupil not found');

    const teachesClass = role === Role.TEACHER && pupil.classId
      ? await this.teacherOwnsClass(userId, pupil.classId)
      : false;
    const head = role === Role.HEAD
      ? await this.prisma.headProfile.findUnique({ where: { userId } })
      : null;
    const refused = progressAccessError(role, {
      parentOfChild: pupil.parentLinks.some((link) => link.parent.userId === userId),
      ownPupil: pupil.userId === userId,
      teachesClass,
      headOfSchool: Boolean(head && pupil.schoolId === head.schoolId),
    });
    if (refused) throw new ForbiddenException(refused);

    const name = pupilName(pupil);
    const presented = {
      studentId: pupil.id,
      firstName: name.firstName,
      lastName: name.lastName,
      schoolName: pupil.school?.name ?? '',
      phase: pupil.school?.phase ?? '',
      canSignIn: pupilCanLogin(pupil.school?.phase ?? ''),
    };

    if (pupil.school?.phase === 'NURSERY') {
      const notes = await this.prisma.observation.findMany({
        where: { studentId: pupil.id },
        orderBy: { createdAt: 'asc' },
      });
      const visible = rowsForViewer(notes, role);
      return {
        kind: 'observation' as const,
        pupil: presented,
        includesUnreleased: notes.some((note) => note.releasedAt == null) && role !== 'PARENT' && role !== 'STUDENT',
        observations: visible.map((note) => ({
          area: note.area,
          note: note.note,
          released: note.releasedAt != null,
        })),
      };
    }

    const ownResults = await this.prisma.result.findMany({
      where: { studentId: pupil.id },
      include: { subject: true, term: true },
      orderBy: { term: { startDate: 'asc' } },
    });
    const classResults = pupil.classId
      ? await this.prisma.result.findMany({
          where: { student: { classId: pupil.classId } },
          include: { subject: true, term: true },
        })
      : [];
    const visibleOwn = rowsForViewer(ownResults, role);
    const visibleClass = rowsForViewer(classResults, role);
    return {
      kind: 'scores' as const,
      pupil: presented,
      includesUnreleased: ownResults.some((result) => result.releasedAt == null) && role !== 'PARENT' && role !== 'STUDENT',
      trends: buildTrends(visibleOwn.map(toPoint)),
      comparison: buildComparison(visibleOwn.map(toPoint), visibleClass.map(toPoint)),
    };
  }

  private async teacherOwnsClass(userId: string, classId: string) {
    const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
    if (!teacher) return false;
    const row = await this.prisma.classSubjectTeacher.findFirst({ where: { teacherId: teacher.id, classId } });
    return Boolean(row);
  }

  private presentPupils(pupils: { id: string; firstName: string; lastName: string; school?: { name: string; phase: string } | null; user?: { firstName?: string | null; lastName?: string | null } | null }[]) {
    const unique = new Map<string, (typeof pupils)[number]>();
    for (const pupil of pupils) unique.set(pupil.id, pupil);
    return [...unique.values()]
      .map((pupil) => {
        const name = pupilName(pupil);
        return {
          studentId: pupil.id,
          firstName: name.firstName,
          lastName: name.lastName,
          schoolName: pupil.school?.name ?? '',
          phase: pupil.school?.phase ?? '',
          canSignIn: pupilCanLogin(pupil.school?.phase ?? ''),
        };
      })
      .sort((a, b) => compareSchoolPhase(a.phase, b.phase) || a.firstName.localeCompare(b.firstName));
  }
}

function toPoint(result: { termId: string; term: { name: string }; subject: { name: string }; score: number; maxScore: number }): ScorePoint {
  return {
    termId: result.termId,
    termName: result.term.name,
    subject: result.subject.name,
    score: result.score,
    maxScore: result.maxScore,
  };
}
