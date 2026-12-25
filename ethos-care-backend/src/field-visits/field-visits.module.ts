import { Module } from '@nestjs/common';
import { CasesModule } from '../cases/cases.module';
import { FieldVisitsController } from './field-visits.controller';
import { FieldVisitsService } from './field-visits.service';
import { VisitLinksController } from './visit-links.controller';

@Module({
  imports: [CasesModule],
  controllers: [FieldVisitsController, VisitLinksController],
  providers: [FieldVisitsService],
})
export class FieldVisitsModule {}
