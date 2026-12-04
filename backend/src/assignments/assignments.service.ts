import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { CreateAssignmentDto, UpdateAssignmentDto, SubmitAssignmentDto, GradeSubmissionDto } from './dto/assignment.dto';
import { Role } from '@prisma/client';
import { assignmentSchoolError, classAssignmentError, submitError } from './work';
import { pupilName } from '../common/pupil-name';
import { pupilCanLogin } from '../school/phase-rules';
import { compareSchoolPhase } from '../fees/bill';

@Injectable()
export class AssignmentsService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private audit: AuditService,
  ) {}

  // ── Teacher creates assignment ──────────────────────────────────────────────
  async create(userId: string, dto: CreateAssignmentDto) {
    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (!teacherProfileId) throw new ForbiddenException('Teacher profile not found');

    const ownsClass = await this.users.verifyTeacherOwnsClass(userId, dto.classId, dto.subjectId);
    if (!ownsClass) throw new ForbiddenException('You are not assigned to this class/subject');

    const schoolClass = await this.prisma.class.findUnique({
      where: { id: dto.classId },
      include: { school: true },
    });
    if (!schoolClass) throw new NotFoundException('Class not found');
    const schoolError = assignmentSchoolError(schoolClass.school.phase);
    if (schoolError) throw new BadRequestException(schoolError);

    const assignment = await this.prisma.assignment.create({
      data: {
        title: dto.title,
        description: dto.description,
        teacherId: teacherProfileId,
        classId: dto.classId,
        subjectId: dto.subjectId,
        termId: dto.termId,
        dueDate: new Date(dto.dueDate),
        maxScore: dto.maxScore ?? 100,
        status: dto.status ?? 'DRAFT',
      },
      include: { class: true, subject: true, term: true },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Assignment',
      entityId: assignment.id,
      details: `Created assignment: ${assignment.title}`,
    });

    return assignment;
  }

  // ── Teacher updates assignment ──────────────────────────────────────────────
  async update(userId: string, assignmentId: string, dto: UpdateAssignmentDto) {
    const existing = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { teacher: true },
    });
    if (!existing) throw new NotFoundException('Assignment not found');

    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (existing.teacherId !== teacherProfileId) {
      throw new ForbiddenException('You can only update your own assignments');
    }

    const updated = await this.prisma.assignment.update({
      where: { id: assignmentId },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.dueDate && { dueDate: new Date(dto.dueDate) }),
        ...(dto.maxScore !== undefined && { maxScore: dto.maxScore }),
        ...(dto.status && { status: dto.status }),
      },
      include: { class: true, subject: true, term: true },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Assignment',
      entityId: assignmentId,
    });

    return updated;
  }

  // ── Student submits work ────────────────────────────────────────────────────
  async submitWork(userId: string, assignmentId: string, dto: SubmitAssignmentDto) {
    const pupil = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { school: true },
    });
    if (!pupil) throw new ForbiddenException('Student profile not found');

    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    const refused = submitError({
      pupilPhase: pupil.school?.phase ?? '',
      pupilClassId: pupil.classId,
      assignmentClassId: assignment.classId,
      status: assignment.status,
    });
    if (refused) throw new BadRequestException(refused);
    const studentProfileId = pupil.id;

    const isLate = new Date() > assignment.dueDate;

    const submission = await this.prisma.submission.upsert({
      where: {
        assignmentId_studentId: { assignmentId, studentId: studentProfileId },
      },
      create: {
        assignmentId,
        studentId: studentProfileId,
        content: dto.content,
        status: isLate ? 'LATE' : 'SUBMITTED',
        submittedAt: new Date(),
      },
      update: {
        content: dto.content,
        status: isLate ? 'LATE' : 'SUBMITTED',
        submittedAt: new Date(),
      },
      include: { assignment: { include: { subject: true } } },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Submission',
      entityId: submission.id,
      details: `Submitted work for: ${assignment.title}`,
    });

    return submission;
  }

  // ── Teacher grades submission ───────────────────────────────────────────────
  async gradeSubmission(userId: string, submissionId: string, dto: GradeSubmissionDto) {
    const submission = await this.prisma.submission.findUnique({
      where: { id: submissionId },
      include: { assignment: true },
    });
    if (!submission) throw new NotFoundException('Submission not found');

    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (submission.assignment.teacherId !== teacherProfileId) {
      throw new ForbiddenException('You can only grade submissions for your assignments');
    }

    const graded = await this.prisma.submission.update({
      where: { id: submissionId },
      data: {
        score: dto.score,
        feedback: dto.feedback,
        status: 'GRADED',
        gradedAt: new Date(),
      },
      include: {
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
        assignment: { include: { subject: true } },
      },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Submission',
      entityId: submissionId,
      details: `Graded submission: score ${dto.score}`,
    });

    return graded;
  }

  // ── Get assignments for a class (teacher view) ──────────────────────────────
  async getForClass(userId: string, classId: string, role: Role) {
    const schoolClass = await this.prisma.class.findUnique({ where: { id: classId } });
    if (!schoolClass) throw new NotFoundException('Class not found');
    const teachesClass = role === Role.TEACHER ? await this.users.verifyTeacherOwnsClass(userId, classId) : false;
    const head = role === Role.HEAD
      ? await this.prisma.headProfile.findUnique({ where: { userId } })
      : null;
    const refused = classAssignmentError(role, teachesClass, head?.schoolId === schoolClass.schoolId);
    if (refused) throw new ForbiddenException(refused);

    return this.prisma.assignment.findMany({
      where: { classId },
      include: {
        subject: true,
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ── Get assignments for a student ───────────────────────────────────────────
  async getForStudent(userId: string, studentProfileId: string, role: Role) {
    if (role === Role.STUDENT) {
      const isOwner = await this.users.verifyStudentIdentity(userId, studentProfileId);
      if (!isOwner) throw new ForbiddenException('Access denied');
    } else if (role === Role.PARENT) {
      const isParent = await this.users.verifyParentOwnsStudent(userId, studentProfileId);
      if (!isParent) throw new ForbiddenException('Access denied');
    } else if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      const pupil = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId } });
      if (!head || !pupil || pupil.schoolId !== head.schoolId) {
        throw new ForbiddenException('This pupil is not in your school.');
      }
    }

    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
    });
    if (!student || !student.classId) throw new NotFoundException('Student or class not found');

    return this.prisma.assignment.findMany({
      where: { classId: student.classId, status: 'PUBLISHED' },
      include: {
        subject: true,
        submissions: {
          where: { studentId: studentProfileId },
        },
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { dueDate: 'desc' },
    });
  }

  // ── Get single assignment with submissions (teacher) ────────────────────────
  async getOneWithSubmissions(userId: string, role: Role, assignmentId: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        subject: true,
        class: true,
        term: true,
        submissions: {
          include: {
            student: { include: { user: { select: { firstName: true, lastName: true } } } },
            attachments: true,
          },
        },
        attachments: true,
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (role === Role.ADMIN) return this.withPupilNames(assignment);
    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (head && assignment.class.schoolId === head.schoolId) return this.withPupilNames(assignment);
      throw new ForbiddenException('This class is not in your school.');
    }
    const teacherProfileId = await this.users.getTeacherProfileId(userId);
    if (assignment.teacherId !== teacherProfileId) {
      throw new ForbiddenException('Access denied');
    }

    return this.withPupilNames(assignment);
  }

  async listForViewer(userId: string, role: Role) {
    if (role === Role.PARENT) return { assignments: [], children: await this.parentGroups(userId) };
    if (role === Role.STUDENT) return { assignments: await this.ownClassAssignments(userId), children: null };
    if (role === Role.TEACHER) return { assignments: await this.taughtAssignments(userId), children: null };
    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head) return { assignments: [], children: null };
      const rows = await this.prisma.assignment.findMany({
        where: { class: { schoolId: head.schoolId } },
        include: this.readerInclude(),
        orderBy: { dueDate: 'desc' },
      });
      return { assignments: rows.map((row) => this.withPupilNames(row)), children: null };
    }
    if (role === Role.ADMIN) {
      const rows = await this.prisma.assignment.findMany({
        include: this.readerInclude(),
        orderBy: { dueDate: 'desc' },
      });
      return { assignments: rows.map((row) => this.withPupilNames(row)), children: null };
    }
    return { assignments: [], children: null };
  }

  private readerInclude() {
    return {
      subject: true,
      class: { include: { school: { select: { name: true, phase: true } } } },
      teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
      submissions: {
        include: { student: { include: { user: { select: { firstName: true, lastName: true } } } } },
      },
      _count: { select: { submissions: true } },
    };
  }

  private withPupilNames<T extends { submissions?: { student: Parameters<typeof pupilName>[0] }[] }>(assignment: T) {
    return {
      ...assignment,
      submissions: (assignment.submissions ?? []).map((submission) => ({
        ...submission,
        pupilName: `${pupilName(submission.student).firstName} ${pupilName(submission.student).lastName}`.trim(),
      })),
    };
  }

  private async taughtAssignments(userId: string) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      include: { classSubjects: { select: { classId: true } } },
    });
    if (!teacher) return [];
    const classIds = [...new Set(teacher.classSubjects.map((row) => row.classId))];
    const rows = await this.prisma.assignment.findMany({
      where: { classId: { in: classIds } },
      include: this.readerInclude(),
      orderBy: { dueDate: 'desc' },
    });
    return rows.map((row) => this.withPupilNames(row));
  }

  private async ownClassAssignments(userId: string) {
    const pupil = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { school: true },
    });
    if (!pupil?.classId || pupil.school?.phase === 'NURSERY') return [];
    const rows = await this.prisma.assignment.findMany({
      where: { classId: pupil.classId, status: 'PUBLISHED' },
      include: {
        subject: true,
        class: { include: { school: { select: { name: true, phase: true } } } },
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        submissions: { where: { studentId: pupil.id } },
      },
      orderBy: { dueDate: 'desc' },
    });
    return rows;
  }

  private async parentGroups(userId: string) {
    const parent = await this.prisma.parentProfile.findUnique({
      where: { userId },
      include: {
        childLinks: {
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true } },
                school: { select: { name: true, phase: true } },
              },
            },
          },
        },
      },
    });
    if (!parent) return [];
    const groups = [];
    for (const link of parent.childLinks) {
      const pupil = link.student;
      const name = pupilName(pupil);
      const phase = pupil.school?.phase ?? '';
      const nursery = phase === 'NURSERY';
      const assignments = nursery || !pupil.classId
        ? []
        : await this.prisma.assignment.findMany({
            where: { classId: pupil.classId, status: 'PUBLISHED' },
            include: {
              subject: true,
              class: { include: { school: { select: { name: true, phase: true } } } },
              teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
              submissions: { where: { studentId: pupil.id } },
            },
            orderBy: { dueDate: 'desc' },
          });
      groups.push({
        studentId: pupil.id,
        firstName: name.firstName,
        lastName: name.lastName,
        schoolName: pupil.school?.name ?? '',
        phase,
        canSignIn: pupilCanLogin(phase),
        note: nursery ? 'Nursery work is an observation, not an assignment.' : null,
        assignments,
      });
    }
    return groups.sort((a, b) => compareSchoolPhase(a.phase, b.phase));
  }
}
