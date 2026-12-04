import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '@prisma/client';
import { pupilName } from '../common/pupil-name';
import { pupilCanLogin } from '../school/phase-rules';
import { bookMeetingError, meetingSchoolId } from './meeting';

const slotInclude = {
  school: { select: { id: true, name: true, phase: true } },
  teacher: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
  parent: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
  student: {
    include: {
      user: { select: { firstName: true, lastName: true } },
      school: { select: { phase: true } },
    },
  },
} as const;

@Injectable()
export class ConferencesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async createSlots(
    userId: string,
    data: { date: string; slots: { startTime: string; endTime: string }[]; location?: string; meetingUrl?: string; schoolId?: string },
  ) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      include: { classSubjects: { include: { class: { select: { schoolId: true } } } } },
    });
    if (!teacher) throw new ForbiddenException('Teacher profile not found');

    const chosen = meetingSchoolId(
      teacher.classSubjects.map((row) => row.class.schoolId),
      data.schoolId,
    );
    if ('error' in chosen) throw new BadRequestException(chosen.error);

    const created = await this.prisma.conferenceSlot.createMany({
      data: data.slots.map((slot) => ({
        teacherId: teacher.id,
        schoolId: chosen.schoolId,
        date: new Date(data.date),
        startTime: slot.startTime,
        endTime: slot.endTime,
        location: data.location,
        meetingUrl: data.meetingUrl,
      })),
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'ConferenceSlot',
      details: `Created ${created.count} meeting times for ${data.date}`,
    });

    return { created: created.count };
  }

  async getAvailableSlots(userId: string, role: Role) {
    if (role !== Role.PARENT) return [];
    const parent = await this.prisma.parentProfile.findUnique({
      where: { userId },
      include: {
        childLinks: {
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true } },
                school: true,
                class: true,
              },
            },
          },
        },
      },
    });
    if (!parent) return [];

    const children = parent.childLinks
      .map((link) => link.student)
      .filter((pupil) => pupil.classId && pupil.schoolId);
    if (children.length === 0) return [];

    const taught = await this.prisma.classSubjectTeacher.findMany({
      where: { classId: { in: children.map((pupil) => pupil.classId!) } },
      select: { teacherId: true, classId: true },
    });

    const slots = await this.prisma.conferenceSlot.findMany({
      where: {
        status: 'AVAILABLE',
        date: { gte: new Date(new Date().toISOString().slice(0, 10)) },
        teacherId: { in: [...new Set(taught.map((row) => row.teacherId))] },
        schoolId: { in: [...new Set(children.map((pupil) => pupil.schoolId!))] },
      },
      include: slotInclude,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    return slots.flatMap((slot) => {
      const bookable = children.filter((pupil) => (
        pupil.schoolId === slot.schoolId
        && taught.some((row) => row.teacherId === slot.teacherId && row.classId === pupil.classId)
      ));
      if (bookable.length === 0) return [];
      return [{
        ...this.presentSlot(slot),
        children: bookable.map((pupil) => this.presentPupil(pupil)),
      }];
    });
  }

  async bookSlot(userId: string, slotId: string, data: { studentId: string; notes?: string }) {
    const parent = await this.prisma.parentProfile.findUnique({ where: { userId } });
    if (!parent) throw new ForbiddenException('Parent profile not found');

    const slot = await this.prisma.conferenceSlot.findUnique({
      where: { id: slotId },
      include: { teacher: { include: { user: true, classSubjects: { select: { classId: true } } } } },
    });
    if (!slot) throw new NotFoundException('Slot not found');

    const link = await this.prisma.parentStudent.findFirst({
      where: { parentId: parent.id, studentId: data.studentId },
      include: { student: { include: { school: true, user: { select: { firstName: true, lastName: true } } } } },
    });
    const pupil = link?.student;
    const refused = bookMeetingError({
      linked: Boolean(link),
      pupilSchoolId: pupil?.schoolId ?? null,
      slotSchoolId: slot.schoolId,
      teachesChild: Boolean(pupil?.classId && slot.teacher.classSubjects.some((row) => row.classId === pupil.classId)),
      status: slot.status,
    });
    if (refused) throw new BadRequestException(refused);

    const booked = await this.prisma.conferenceSlot.update({
      where: { id: slotId },
      data: {
        parentId: parent.id,
        studentId: data.studentId,
        notes: data.notes,
        status: 'BOOKED',
      },
      include: slotInclude,
    });

    const name = pupilName(pupil!);
    await this.notifications.create({
      userId: slot.teacher.userId,
      type: 'GENERAL',
      title: 'Meeting booked',
      body: `${name.firstName} ${name.lastName} is booked for ${slot.startTime}–${slot.endTime} on ${slot.date.toISOString().slice(0, 10)}.`,
      link: '/portal/conferences',
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'ConferenceSlot',
      entityId: slotId,
      details: 'Parent booked a meeting',
    });

    return this.presentSlot(booked);
  }

  async cancelSlot(userId: string, slotId: string, role: Role) {
    const slot = await this.prisma.conferenceSlot.findUnique({
      where: { id: slotId },
      include: { teacher: true, parent: true },
    });
    if (!slot) throw new NotFoundException('Slot not found');

    if (role === Role.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
      if (slot.teacherId !== teacher?.id) throw new ForbiddenException('Not your slot');
    } else if (role === Role.PARENT) {
      const parent = await this.prisma.parentProfile.findUnique({ where: { userId } });
      if (slot.parentId !== parent?.id) throw new ForbiddenException('Not your booking');
    } else if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (slot.schoolId !== head?.schoolId) throw new ForbiddenException('This meeting is not in your school.');
    } else if (role !== Role.ADMIN) {
      throw new ForbiddenException('Access denied');
    }

    const updated = await this.prisma.conferenceSlot.update({
      where: { id: slotId },
      data: { status: 'CANCELLED', parentId: null, studentId: null },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'ConferenceSlot',
      entityId: slotId,
      details: 'Meeting cancelled',
    });

    return updated;
  }

  async getMyConferences(userId: string, role: Role) {
    if (role === Role.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
      if (!teacher) return [];
      const rows = await this.prisma.conferenceSlot.findMany({
        where: { teacherId: teacher.id },
        include: slotInclude,
        orderBy: [{ date: 'desc' }, { startTime: 'asc' }],
      });
      return rows.map((row) => this.presentSlot(row));
    }

    if (role === Role.PARENT) {
      const parent = await this.prisma.parentProfile.findUnique({ where: { userId } });
      if (!parent) return [];
      const rows = await this.prisma.conferenceSlot.findMany({
        where: { parentId: parent.id },
        include: slotInclude,
        orderBy: [{ date: 'desc' }, { startTime: 'asc' }],
      });
      return rows.map((row) => this.presentSlot(row));
    }

    if (role === Role.HEAD) {
      const head = await this.prisma.headProfile.findUnique({ where: { userId } });
      if (!head) return [];
      const rows = await this.prisma.conferenceSlot.findMany({
        where: { schoolId: head.schoolId },
        include: slotInclude,
        orderBy: [{ date: 'desc' }, { startTime: 'asc' }],
      });
      return rows.map((row) => this.presentSlot(row));
    }

    if (role !== Role.ADMIN) return [];
    const rows = await this.prisma.conferenceSlot.findMany({
      where: { status: 'BOOKED' },
      include: slotInclude,
      orderBy: [{ date: 'desc' }, { startTime: 'asc' }],
    });
    return rows.map((row) => this.presentSlot(row));
  }

  private presentPupil(student: { id: string; firstName: string; lastName: string; school?: { phase: string } | null; user?: { firstName?: string | null; lastName?: string | null } | null }) {
    const name = pupilName(student);
    return {
      id: student.id,
      firstName: name.firstName,
      lastName: name.lastName,
      canSignIn: pupilCanLogin(student.school?.phase ?? ''),
    };
  }

  private presentSlot<T extends { student?: { id: string; firstName: string; lastName: string; school?: { phase: string } | null; user?: { firstName?: string | null; lastName?: string | null } | null } | null }>(slot: T) {
    return {
      ...slot,
      pupil: slot.student ? this.presentPupil(slot.student) : null,
    };
  }
}
