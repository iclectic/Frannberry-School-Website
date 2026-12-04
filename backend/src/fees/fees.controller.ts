import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { FeesService } from './fees.service';
import { CreateFeeTemplateDto, GenerateInvoicesDto, RecordPaymentDto } from './dto';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('Fees')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('fees')
export class FeesController {
  constructor(private feesService: FeesService) {}

  @Post('templates')
  @Roles(Role.ADMIN)
  createTemplate(@Body() body: CreateFeeTemplateDto) {
    return this.feesService.createTemplate(body);
  }

  @Get('templates')
  @Roles(Role.ADMIN, Role.HEAD)
  async getTemplates(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    const schoolId = role === Role.HEAD ? await this.feesService.headSchoolId(userId) : undefined;
    if (role === Role.HEAD && !schoolId) return [];
    return this.feesService.getTemplates(schoolId ?? undefined);
  }

  @Post('invoices/generate')
  @Roles(Role.ADMIN)
  generateInvoices(@Body() body: GenerateInvoicesDto) {
    return this.feesService.generateInvoices(body.feeTemplateId);
  }

  @Get('invoices')
  @Roles(Role.ADMIN, Role.HEAD)
  async getInvoices(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Query('studentId') studentId?: string,
    @Query('status') status?: string,
  ) {
    const schoolId = role === Role.HEAD ? await this.feesService.headSchoolId(userId) : undefined;
    if (role === Role.HEAD && !schoolId) return [];
    return this.feesService.getInvoices({ studentId, status, schoolId: schoolId ?? undefined });
  }

  @Get('invoices/:id')
  getInvoiceById(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') id: string,
  ) {
    return this.feesService.getInvoiceById(userId, role, id);
  }

  @Get('my')
  @Roles(Role.PARENT, Role.STUDENT)
  getMy(@CurrentUser('id') userId: string, @CurrentUser('role') role: Role) {
    return this.feesService.getMyFees(userId, role);
  }

  @Post('payments')
  @Roles(Role.ADMIN)
  recordPayment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Body() body: RecordPaymentDto,
  ) {
    return this.feesService.recordPayment(userId, role, body);
  }
}
