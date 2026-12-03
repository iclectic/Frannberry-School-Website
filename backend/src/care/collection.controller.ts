import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CollectionService } from './collection.service';
import { CreateCollectionDto } from './dto';

@Controller('collection')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CollectionController {
  constructor(private collection: CollectionService) {}

  @Get('permissions')
  @Roles(Role.PARENT, Role.TEACHER, Role.HEAD, Role.ADMIN, Role.STUDENT, Role.STAFF)
  list(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.collection.list(userId, role);
  }

  @Post('permissions')
  @Roles(Role.PARENT, Role.TEACHER, Role.HEAD, Role.ADMIN, Role.STUDENT, Role.STAFF)
  create(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role, @Body() dto: CreateCollectionDto) {
    return this.collection.create(userId, role, dto);
  }

  @Delete('permissions/:id')
  @Roles(Role.PARENT, Role.TEACHER, Role.HEAD, Role.ADMIN)
  remove(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role, @Param('id') id: string) {
    return this.collection.remove(userId, role, id);
  }
}
