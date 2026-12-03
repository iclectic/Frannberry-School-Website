import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { UsersModule } from '../users/users.module';
import { CollectionController } from './collection.controller';
import { CollectionService } from './collection.service';
import { SafeguardingController } from './safeguarding.controller';
import { SafeguardingService } from './safeguarding.service';

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [SafeguardingController, CollectionController],
  providers: [SafeguardingService, CollectionService],
})
export class CareModule {}
