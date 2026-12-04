import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { pupilName } from '../common/pupil-name';
import { pupilCanLogin } from '../school/phase-rules';
import {
  applyPayment,
  classFeeError,
  compareSchoolPhase,
  formatNaira,
  invoiceAccessError,
  pupilMatchesFee,
  recordPaymentError,
} from './bill';
import { CreateFeeTemplateDto, RecordPaymentDto } from './dto';

const invoiceInclude = {
  student: {
    include: {
      user: { select: { firstName: true, lastName: true } },
      school: { select: { id: true, name: true, phase: true } },
    },
  },
  feeTemplate: { select: { name: true, schoolId: true } },
  payments: true,
} as const;

@Injectable()
export class FeesService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async createTemplate(data: CreateFeeTemplateDto) {
    const school = await this.prisma.school.findUnique({ where: { id: data.schoolId } });
    if (!school) throw new NotFoundException('School not found');

    let classSchoolId: string | null = null;
    if (data.classId) {
      const schoolClass = await this.prisma.class.findUnique({ where: { id: data.classId } });
      if (!schoolClass) throw new NotFoundException('Class not found');
      classSchoolId = schoolClass.schoolId;
    }
    const mismatch = classFeeError(data.schoolId, classSchoolId);
    if (mismatch) throw new BadRequestException(mismatch);

    return this.prisma.feeTemplate.create({
      data: {
        name: data.name,
        description: data.description,
        amount: data.amount,
        schoolId: data.schoolId,
        termId: data.termId,
        classId: data.classId,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
      include: {
        school: { select: { id: true, name: true, phase: true } },
        term: { select: { name: true } },
        class: { select: { name: true, section: true } },
      },
    });
  }

  async getTemplates(schoolId?: string) {
    return this.prisma.feeTemplate.findMany({
      where: schoolId ? { schoolId } : undefined,
      include: {
        school: { select: { id: true, name: true, phase: true } },
        term: { select: { name: true } },
        class: { select: { name: true, section: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateInvoices(feeTemplateId: string) {
    const template = await this.prisma.feeTemplate.findUnique({ where: { id: feeTemplateId } });
    if (!template) throw new NotFoundException('Fee template not found');

    const pupils = await this.prisma.studentProfile.findMany({
      where: { schoolId: template.schoolId },
      include: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
    const billed = pupils.filter((pupil) => pupilMatchesFee(pupil, template));

    const invoices = [];
    for (const student of billed) {
      const existing = await this.prisma.invoice.findFirst({
        where: { studentId: student.id, feeTemplateId },
      });
      if (existing) continue;

      const count = await this.prisma.invoice.count();
      const invoice = await this.prisma.invoice.create({
        data: {
          invoiceNo: `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`,
          studentId: student.id,
          feeTemplateId,
          amount: template.amount,
          dueDate: template.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });
      invoices.push(invoice);

      const name = pupilName(student);
      const body = `An invoice of ${formatNaira(template.amount)} for "${template.name}" has been issued.`;
      if (student.userId) {
        await this.notificationsService.create({
          userId: student.userId,
          type: 'FEE',
          title: 'New fee invoice',
          body,
          link: '/portal/fees',
        });
      }

      const parentLinks = await this.prisma.parentStudent.findMany({
        where: { studentId: student.id },
        include: { parent: { select: { userId: true } } },
      });
      for (const link of parentLinks) {
        await this.notificationsService.create({
          userId: link.parent.userId,
          type: 'FEE',
          title: 'New fee invoice',
          body: `An invoice of ${formatNaira(template.amount)} for "${template.name}" has been issued for ${name.firstName} ${name.lastName}.`,
          link: '/portal/fees',
        });
      }
    }

    return { generated: invoices.length, invoices };
  }

  async getInvoices(filters?: { studentId?: string; status?: string; schoolId?: string }) {
    return this.prisma.invoice.findMany({
      where: {
        ...(filters?.studentId ? { studentId: filters.studentId } : {}),
        ...(filters?.status ? { status: filters.status as never } : {}),
        ...(filters?.schoolId ? { student: { schoolId: filters.schoolId } } : {}),
      },
      include: invoiceInclude,
      orderBy: { issuedAt: 'desc' },
    });
  }

  async getMyFees(userId: string, role: string) {
    if (role === Role.STUDENT) {
      const student = await this.prisma.studentProfile.findUnique({ where: { userId } });
      if (!student) return [];
      return this.getInvoices({ studentId: student.id });
    }

    if (role === Role.PARENT) {
      const parent = await this.prisma.parentProfile.findUnique({
        where: { userId },
        include: {
          childLinks: {
            include: {
              student: {
                include: {
                  user: { select: { firstName: true, lastName: true } },
                  school: { select: { id: true, name: true, phase: true } },
                },
              },
            },
          },
        },
      });
      if (!parent) return [];

      const groups = [];
      for (const link of parent.childLinks) {
        const name = pupilName(link.student);
        const invoices = await this.getInvoices({ studentId: link.studentId });
        groups.push({
          studentId: link.student.id,
          firstName: name.firstName,
          lastName: name.lastName,
          schoolName: link.student.school?.name ?? '',
          phase: link.student.school?.phase ?? '',
          canSignIn: pupilCanLogin(link.student.school?.phase ?? ''),
          invoices,
        });
      }
      return groups.sort((a, b) => compareSchoolPhase(a.phase, b.phase));
    }

    return [];
  }

  async headSchoolId(userId: string): Promise<string | null> {
    const head = await this.prisma.headProfile.findUnique({ where: { userId } });
    return head?.schoolId ?? null;
  }

  async recordPayment(recordedById: string, role: string, data: RecordPaymentDto) {
    const refused = recordPaymentError(role);
    if (refused) throw new ForbiddenException(refused);

    const invoice = await this.prisma.invoice.findUnique({ where: { id: data.invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const next = applyPayment(invoice.amount, invoice.amountPaid, data.amount);
    if ('error' in next) throw new BadRequestException(next.error);

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          invoiceId: data.invoiceId,
          amount: data.amount,
          method: data.method || 'OTHER',
          reference: data.reference,
          note: data.note,
          recordedById,
        },
      });
      await tx.invoice.update({
        where: { id: data.invoiceId },
        data: { amountPaid: next.amountPaid, status: next.status },
      });
      return payment;
    });
  }

  async getInvoiceById(userId: string, role: string, id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        ...invoiceInclude,
        payments: {
          include: { recordedBy: { select: { firstName: true, lastName: true } } },
          orderBy: { paidAt: 'desc' },
        },
        student: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
            school: { select: { id: true, name: true, phase: true } },
            parentLinks: { include: { parent: { select: { userId: true } } } },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const headSchoolId = role === Role.HEAD ? await this.headSchoolId(userId) : null;
    const refused = invoiceAccessError(role, {
      headOfSchool: Boolean(headSchoolId && invoice.student.schoolId === headSchoolId),
      parentOfChild: invoice.student.parentLinks.some((link) => link.parent.userId === userId),
      ownPupil: invoice.student.userId === userId,
    });
    if (refused) throw new ForbiddenException(refused);
    return invoice;
  }
}
