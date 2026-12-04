import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('pupils')
  @Roles(Role.PARENT, Role.STUDENT, Role.TEACHER, Role.HEAD, Role.ADMIN)
  pupils(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.analyticsService.pupilsForViewer(userId, role);
  }

  @Get('my')
  @Roles(Role.STUDENT)
  my(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.analyticsService.myProgress(userId, role);
  }

  @Get('student/:studentId')
  @Roles(Role.PARENT, Role.STUDENT, Role.TEACHER, Role.HEAD, Role.ADMIN)
  student(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('studentId') studentId: string,
  ) {
    return this.analyticsService.progressFor(userId, role, studentId);
  }
}
