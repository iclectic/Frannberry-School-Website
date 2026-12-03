import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { CreateResultDto, UpdateResultDto } from './dto/result.dto';
import { Role } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { pupilName } from '../common/pupil-name';
import { phaseRule } from '../school/phase-rules';
import { canReleaseProgress, EYFS_AREAS, progressError, recordsForRole, releaseClearedByEdit, visibleToFamily } from './release';

@Injectable()
export class ResultsService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async create(userId: string, dto: CreateResultDto) {
    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (!teacherProfileId) throw new ForbiddenException('Teacher profile not found');

    const student = await this.loadPupil(dto.studentId);
    const phase = this.pupilPhase(student);
    const scoreError = progressError(phase ?? '', 'score');
    if (scoreError) throw new BadRequestException(scoreError);
    if (!student.classId) throw new NotFoundException('Student not found');

    const ownsClass = await this.users.verifyTeacherOwnsClass(userId, student.classId, dto.subjectId);
    if (!ownsClass) throw new ForbiddenException('You are not assigned to this student\'s class/subject');

    const result = await this.prisma.result.create({
      data: {
        studentId: dto.studentId,
        subjectId: dto.subjectId,
        termId: dto.termId,
        teacherId: teacherProfileId,
        assessmentType: dto.assessmentType,
        score: dto.score,
        maxScore: dto.maxScore ?? 100,
        comment: dto.comment,
      },
      include: {
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
        subject: true,
        term: true,
      },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Result',
      entityId: result.id,
      details: `Entered result: ${dto.score}/${dto.maxScore ?? 100} for ${dto.assessmentType}`,
    });

    return result;
  }

  async update(userId: string, resultId: string, dto: UpdateResultDto) {
    const existing = await this.prisma.result.findUnique({
      where: { id: resultId },
    });
    if (!existing) throw new NotFoundException('Result not found');

    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (existing.teacherId !== teacherProfileId) {
      throw new ForbiddenException('You can only update your own results');
    }

    const updated = await this.prisma.result.update({
      where: { id: resultId },
      data: {
        ...(dto.score !== undefined && { score: dto.score }),
        ...(dto.maxScore !== undefined && { maxScore: dto.maxScore }),
        ...(dto.comment !== undefined && { comment: dto.comment }),
        ...releaseClearedByEdit(),
      },
      include: {
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
        subject: true,
        term: true,
      },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Result',
      entityId: resultId,
    });

    return updated;
  }

  async getForStudent(userId: string, studentProfileId: string, role: Role, termId?: string) {
    if (role === Role.STUDENT) {
      const isOwner = await this.users.verifyStudentIdentity(userId, studentProfileId);
      if (!isOwner) throw new ForbiddenException('Access denied');
    } else if (role === Role.PARENT) {
      const isParent = await this.users.verifyParentOwnsStudent(userId, studentProfileId);
      if (!isParent) throw new ForbiddenException('Access denied');
    }

    const where: any = { studentId: studentProfileId };
    if (termId) where.termId = termId;
    if (role === Role.PARENT || role === Role.STUDENT) where.releasedAt = { not: null };

    return this.prisma.result.findMany({
      where,
      include: {
        subject: true,
        term: { include: { session: true } },
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: [{ term: { startDate: 'desc' } }, { subject: { name: 'asc' } }],
    });
  }

  async getForClass(userId: string, classId: string, termId: string) {
    const ownsClass = await this.users.verifyTeacherOwnsClass(userId, classId);
    if (!ownsClass) throw new ForbiddenException('Not assigned to this class');

    const students = await this.prisma.studentProfile.findMany({
      where: { classId },
      select: { id: true },
    });
    const studentIds = students.map((s) => s.id);

    return this.prisma.result.findMany({
      where: { studentId: { in: studentIds }, termId },
      include: {
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
        subject: true,
      },
      orderBy: [{ student: { user: { lastName: 'asc' } } }, { subject: { name: 'asc' } }],
    });
  }

  async family(userId: string, role: string) {
    const pupils = role === Role.PARENT ? await this.childrenOf(userId) : await this.selfAsPupil(userId);
    const groups = [];
    for (const pupil of pupils) {
      const phase = this.pupilPhase(pupil);
      const name = pupilName(pupil);
      const shared = {
        pupilId: pupil.id,
        pupilName: `${name.firstName} ${name.lastName}`.trim(),
        schoolName: phaseRule(phase ?? '')?.name ?? null,
        phase,
        keyStage: pupil.class?.keyStage ?? null,
      };
      if (phase === 'NURSERY') {
        const observations = await this.prisma.observation.findMany({
          where: { studentId: pupil.id },
          orderBy: { createdAt: 'desc' },
        });
        groups.push({ ...shared, kind: 'observations' as const, items: recordsForRole(observations, role).map((item) => this.presentObservation(item, shared)) });
      } else {
        const results = await this.prisma.result.findMany({
          where: { studentId: pupil.id },
          include: { subject: true, term: true },
          orderBy: { createdAt: 'desc' },
        });
        groups.push({ ...shared, kind: 'results' as const, items: recordsForRole(results, role).map((item) => this.presentResult(item, shared)) });
      }
    }
    return { groups };
  }

  async teaching(userId: string, role: string) {
    const pupilInclude = { include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } } } } as const;
    let results;
    let observations;
    let pupils;
    let scoreAssignments: { subjectId: string; classId: string; subject: { name: string } }[] = [];
    if (role === Role.ADMIN) {
      results = await this.prisma.result.findMany({ include: { subject: true, term: true, student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      observations = await this.prisma.observation.findMany({ include: { student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      pupils = await this.prisma.studentProfile.findMany(pupilInclude);
    } else if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head) return { items: [], pupils: [], areas: EYFS_AREAS, entry: null };
      const where = { OR: [{ schoolId: head.schoolId }, { class: { schoolId: head.schoolId } }] };
      results = await this.prisma.result.findMany({ where: { student: where }, include: { subject: true, term: true, student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      observations = await this.prisma.observation.findMany({ where: { student: where }, include: { student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      pupils = await this.prisma.studentProfile.findMany({ where, ...pupilInclude });
    } else {
      const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
      if (!teacher) return { items: [], pupils: [], areas: EYFS_AREAS, entry: null };
      const assignments = await this.prisma.classSubjectTeacher.findMany({ where: { teacherId: teacher.id }, include: { subject: true } });
      scoreAssignments = assignments;
      const classIds = assignments.map((assignment) => assignment.classId);
      results = await this.prisma.result.findMany({ where: { teacherId: teacher.id }, include: { subject: true, term: true, student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      observations = await this.prisma.observation.findMany({ where: { recordedById: userId }, include: { student: pupilInclude }, orderBy: { createdAt: 'desc' } });
      pupils = await this.prisma.studentProfile.findMany({ where: { classId: { in: classIds } }, ...pupilInclude });
    }
    const items = [
      ...results.map((result) => this.presentResult(result, this.pupilLabel(result.student))),
      ...observations.map((observation) => this.presentObservation(observation, this.pupilLabel(observation.student))),
    ];
    const labelled = pupils.map((pupil) => ({ ...this.pupilLabel(pupil), pupilId: pupil.id, classId: pupil.classId }));
    const terms = role === Role.TEACHER
      ? await this.prisma.term.findMany({ orderBy: { startDate: 'asc' }, select: { id: true, name: true } })
      : [];
    return {
      items,
      pupils: labelled,
      areas: EYFS_AREAS,
      entry: role === Role.TEACHER ? {
        pupils: labelled.filter((pupil) => pupil.phase !== 'NURSERY'),
        subjects: scoreAssignments.map((assignment) => ({ subjectId: assignment.subjectId, name: assignment.subject.name, classId: assignment.classId })),
        terms,
        assessmentTypes: ['EXAM', 'TEST', 'QUIZ', 'COURSEWORK', 'PROJECT'],
      } : null,
    };
  }

  async createObservation(userId: string, role: string, data: { studentId: string; area: string; note: string }) {
    if (!EYFS_AREAS.includes(data.area as (typeof EYFS_AREAS)[number])) {
      throw new BadRequestException('Choose an Early Years area.');
    }
    if (!data.note?.trim()) throw new BadRequestException('Write the observation.');
    const pupil = await this.loadPupil(data.studentId);
    const phase = this.pupilPhase(pupil);
    const error = progressError(phase ?? '', 'observation');
    if (error) throw new BadRequestException(error);
    await this.assertCanRecord(userId, role, pupil);
    const observation = await this.prisma.observation.create({
      data: { studentId: pupil.id, area: data.area, note: data.note.trim(), recordedById: userId },
    });
    await this.audit.log({ userId, action: 'CREATE', entity: 'Observation', entityId: observation.id, details: `Recorded a Nursery observation for ${data.area}. It is not released.` });
    return this.presentObservation(observation, this.pupilLabel(pupil));
  }

  async releaseResult(userId: string, role: string, id: string) {
    const result = await this.prisma.result.findUnique({
      where: { id },
      include: { subject: true, term: true, student: { include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } }, parentLinks: { include: { parent: { select: { userId: true } } } } } }, teacher: { select: { userId: true } } },
    });
    if (!result) throw new NotFoundException('Result not found');
    await this.assertCanRelease(userId, role, result.teacher.userId === userId, this.pupilSchoolId(result.student));
    if (!result.releasedAt) {
      await this.prisma.result.update({ where: { id }, data: { releasedAt: new Date(), releasedById: userId } });
      await this.tellFamily(result.student, `${this.pupilLabel(result.student).pupilName}'s ${result.subject.name} result has been released.`);
      await this.audit.log({ userId, action: 'UPDATE', entity: 'Result', entityId: id, details: 'Released a result to the family.' });
    }
    const fresh = await this.prisma.result.findUnique({ where: { id }, include: { subject: true, term: true } });
    return this.presentResult(fresh!, this.pupilLabel(result.student));
  }

  async releaseObservation(userId: string, role: string, id: string) {
    const observation = await this.prisma.observation.findUnique({
      where: { id },
      include: { student: { include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } }, parentLinks: { include: { parent: { select: { userId: true } } } } } } },
    });
    if (!observation) throw new NotFoundException('Observation not found');
    await this.assertCanRelease(userId, role, observation.recordedById === userId, this.pupilSchoolId(observation.student));
    if (!observation.releasedAt) {
      await this.prisma.observation.update({ where: { id }, data: { releasedAt: new Date(), releasedById: userId } });
      await this.tellFamily(observation.student, `${this.pupilLabel(observation.student).pupilName}'s Nursery observation has been released.`);
      await this.audit.log({ userId, action: 'UPDATE', entity: 'Observation', entityId: id, details: 'Released a Nursery observation to the family.' });
    }
    const fresh = await this.prisma.observation.findUnique({ where: { id } });
    return this.presentObservation(fresh!, this.pupilLabel(observation.student));
  }

  private async loadPupil(studentId: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } } },
    });
    if (!student) throw new NotFoundException('Pupil not found');
    return student;
  }

  private pupilPhase(pupil: { school: { phase: string } | null; class: { school: { phase: string } } | null }) {
    return pupil.class?.school?.phase ?? pupil.school?.phase ?? null;
  }

  private pupilSchoolId(pupil: { schoolId: string | null; class: { schoolId: string } | null }) {
    return pupil.class?.schoolId ?? pupil.schoolId;
  }

  private pupilLabel(pupil: { id: string; user?: { firstName?: string | null; lastName?: string | null } | null; firstName?: string; lastName?: string; school: { phase: string } | null; class: { keyStage?: string; school: { phase: string } } | null }) {
    const name = pupilName(pupil as any);
    const phase = this.pupilPhase(pupil);
    return {
      pupilId: pupil.id,
      pupilName: `${name.firstName} ${name.lastName}`.trim(),
      schoolName: phaseRule(phase ?? '')?.name ?? null,
      phase,
      keyStage: pupil.class?.keyStage ?? null,
    };
  }

  private presentResult(result: { id: string; score: number; maxScore: number; comment: string | null; assessmentType: string; releasedAt: Date | null; subject?: { name: string } | null; term?: { name: string } | null }, label: { pupilId: string; pupilName: string; schoolName: string | null; phase: string | null; keyStage: string | null }) {
    return {
      ...label,
      id: result.id,
      kind: 'score' as const,
      subject: result.subject?.name ?? null,
      term: result.term?.name ?? null,
      assessmentType: result.assessmentType,
      score: result.score,
      maxScore: result.maxScore,
      comment: result.comment,
      released: visibleToFamily(result.releasedAt),
    };
  }

  private presentObservation(observation: { id: string; area: string; note: string; releasedAt: Date | null }, label: { pupilId: string; pupilName: string; schoolName: string | null; phase: string | null; keyStage: string | null }) {
    return { ...label, id: observation.id, kind: 'observation' as const, area: observation.area, note: observation.note, released: visibleToFamily(observation.releasedAt) };
  }

  private async childrenOf(userId: string) {
    const parent = await this.prisma.parentProfile.findUnique({
      where: { userId },
      include: { childLinks: { include: { student: { include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } } } } } } },
    });
    return (parent?.childLinks ?? []).map((link) => link.student);
  }

  private async selfAsPupil(userId: string) {
    const pupil = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { user: { select: { firstName: true, lastName: true } }, school: true, class: { include: { school: true } } },
    });
    return pupil ? [pupil] : [];
  }

  private async assertCanRecord(userId: string, role: string, pupil: { classId: string | null; schoolId: string | null; class: { schoolId: string } | null }) {
    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head || head.schoolId !== this.pupilSchoolId(pupil)) throw new ForbiddenException('This pupil is not in your school.');
      return;
    }
    if (role === Role.TEACHER && pupil.classId && await this.users.verifyTeacherOwnsClass(userId, pupil.classId)) return;
    throw new ForbiddenException('You are not assigned to this pupil.');
  }

  private async assertCanRelease(userId: string, role: string, ownsRecord: boolean, schoolId: string | null) {
    const head = role === Role.HEAD ? await this.prisma.headProfile.findUnique({ where: { userId } }) : null;
    const error = canReleaseProgress(role, ownsRecord, Boolean(head && schoolId && head.schoolId === schoolId));
    if (error) throw new ForbiddenException(error);
  }

  private async tellFamily(pupil: { userId: string | null; parentLinks?: { parent: { userId: string } }[] }, body: string) {
    const recipients = new Set<string>();
    if (pupil.userId) recipients.add(pupil.userId);
    for (const link of pupil.parentLinks ?? []) recipients.add(link.parent.userId);
    for (const recipient of recipients) {
      await this.notifications.create({ userId: recipient, type: 'RESULT', title: 'Progress released', body, link: '/portal/results' });
    }
  }
}
