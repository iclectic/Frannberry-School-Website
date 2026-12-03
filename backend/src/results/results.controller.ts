import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ResultsService } from './results.service';
import { CreateObservationDto, CreateResultDto, UpdateResultDto } from './dto/result.dto';
import { Role } from '@prisma/client';

@ApiTags('Results')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('results')
export class ResultsController {
  constructor(private resultsService: ResultsService) {}

  @Get('family')
  @Roles(Role.PARENT, Role.STUDENT)
  @ApiOperation({ summary: 'Released progress for a parent or pupil' })
  async family(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.resultsService.family(userId, role);
  }

  @Get('teaching')
  @Roles(Role.TEACHER, Role.HEAD, Role.ADMIN)
  @ApiOperation({ summary: 'Progress a teacher, head, or the office can see, including drafts' })
  async teaching(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.resultsService.teaching(userId, role);
  }

  @Post('observations')
  @Roles(Role.TEACHER, Role.HEAD)
  @ApiOperation({ summary: 'Record a Nursery observation' })
  async createObservation(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Body() dto: CreateObservationDto,
  ) {
    return this.resultsService.createObservation(userId, role, dto);
  }

  @Post('observations/:id/release')
  @Roles(Role.TEACHER, Role.HEAD, Role.ADMIN)
  @ApiOperation({ summary: 'Release a Nursery observation to the family' })
  async releaseObservation(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') id: string,
  ) {
    return this.resultsService.releaseObservation(userId, role, id);
  }

  @Post(':id/release')
  @Roles(Role.TEACHER, Role.HEAD, Role.ADMIN)
  @ApiOperation({ summary: 'Release a result to the family' })
  async release(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') id: string,
  ) {
    return this.resultsService.releaseResult(userId, role, id);
  }

  @Post()
  @Roles(Role.TEACHER)
  @ApiOperation({ summary: 'Enter a result (teacher)' })
  async create(@CurrentUser('id') userId: string, @Body() dto: CreateResultDto) {
    return this.resultsService.create(userId, dto);
  }

  @Patch(':id')
  @Roles(Role.TEACHER)
  @ApiOperation({ summary: 'Update a result (teacher)' })
  async update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateResultDto,
  ) {
    return this.resultsService.update(userId, id, dto);
  }

  @Get('student/:studentProfileId')
  @Roles(Role.STUDENT, Role.PARENT, Role.ADMIN)
  @ApiOperation({ summary: 'Get results for a student' })
  async getForStudent(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('studentProfileId') studentProfileId: string,
    @Query('termId') termId?: string,
  ) {
    return this.resultsService.getForStudent(userId, studentProfileId, role, termId);
  }

  @Get('class/:classId')
  @Roles(Role.TEACHER, Role.ADMIN)
  @ApiOperation({ summary: 'Get results for a class (teacher)' })
  async getForClass(
    @CurrentUser('id') userId: string,
    @Param('classId') classId: string,
    @Query('termId') termId: string,
  ) {
    return this.resultsService.getForClass(userId, classId, termId);
  }
}
