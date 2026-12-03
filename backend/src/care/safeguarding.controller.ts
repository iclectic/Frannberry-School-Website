import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SafeguardingService } from './safeguarding.service';
import { CreateNoteDto } from './dto';

@Controller('safeguarding')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SafeguardingController {
  constructor(private safeguarding: SafeguardingService) {}

  @Get('notes')
  @Roles(Role.TEACHER, Role.HEAD, Role.ADMIN, Role.PARENT, Role.STUDENT, Role.STAFF)
  list(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.safeguarding.list(userId, role);
  }

  @Post('notes')
  @Roles(Role.TEACHER, Role.HEAD, Role.ADMIN, Role.PARENT, Role.STUDENT, Role.STAFF)
  create(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role, @Body() dto: CreateNoteDto) {
    return this.safeguarding.create(userId, role, dto);
  }
}
