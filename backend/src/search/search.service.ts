import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { pupilName } from '../common/pupil-name';
import { phaseRule } from '../school/phase-rules';
import { TeachingScopeService } from '../teaching/teaching-scope.service';
import { isTrustWide, matchesPlacement } from '../teaching/scope';
import { canSignIn, visiblePupils } from './find';

@Injectable()
export class SearchService {
  constructor(
    private prisma: PrismaService,
    private teachingScope: TeachingScopeService,
  ) {}

  async search(userId: string, role: string, query: string) {
    if (!query || query.trim().length < 2) {
      return { pupils: [], announcements: [], blogPosts: [], users: [], conversations: [] };
    }
    const q = query.trim();
    const scope = await this.teachingScope.forUser(userId, role);

    const [pupilRows, announcementRows, blogPosts, users, conversations] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { admissionNo: { contains: q, mode: 'insensitive' } },
            { user: { firstName: { contains: q, mode: 'insensitive' } } },
            { user: { lastName: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: {
          user: { select: { firstName: true, lastName: true } },
          school: true,
          class: { include: { school: true } },
        },
        take: 30,
      }),
      this.prisma.announcement.findMany({
        where: {
          isPublished: true,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { content: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: { class: { select: { keyStage: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.blogPost.findMany({
        where: {
          isPublished: true,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { content: { contains: q, mode: 'insensitive' } },
            { excerpt: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, title: true, slug: true, excerpt: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      ['ADMIN', 'STAFF'].includes(role)
        ? this.prisma.user.findMany({
            where: {
              OR: [
                { firstName: { contains: q, mode: 'insensitive' } },
                { lastName: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            },
            select: { id: true, firstName: true, lastName: true, email: true, role: true },
            take: 10,
          })
        : [],
      this.prisma.conversation.findMany({
        where: {
          participants: { some: { userId } },
          title: { contains: q, mode: 'insensitive' },
        },
        select: { id: true, title: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
    ]);

    const found = pupilRows.map((pupil) => {
      const name = pupilName(pupil);
      const phase = pupil.class?.school?.phase ?? pupil.school?.phase ?? null;
      return {
        pupilId: pupil.id,
        pupilName: `${name.firstName} ${name.lastName}`.trim(),
        admissionNo: pupil.admissionNo,
        schoolId: pupil.class?.schoolId ?? pupil.schoolId,
        schoolName: phaseRule(phase ?? '')?.name ?? null,
        phase,
        classId: pupil.classId,
        className: pupil.class?.name ?? null,
        canSignIn: canSignIn(phase, Boolean(pupil.userId)),
      };
    });

    const announcements = announcementRows.filter((row) => {
      if (scope.audience === 'all') return true;
      const record = {
        schoolId: row.schoolId,
        keyStage: row.scope === 'CLASS' ? row.class?.keyStage ?? null : null,
        classId: row.scope === 'CLASS' ? row.classId : null,
      };
      if (isTrustWide(record)) return true;
      return scope.placements.some((placement) => matchesPlacement(record, placement, 'stage'));
    }).map((row) => ({ id: row.id, title: row.title, scope: row.scope, createdAt: row.createdAt }));

    return {
      pupils: visiblePupils(found, role, scope),
      announcements,
      blogPosts,
      users,
      conversations,
    };
  }
}
