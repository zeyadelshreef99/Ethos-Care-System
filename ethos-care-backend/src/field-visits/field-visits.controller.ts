import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateVisitDto, UpdateVisitDto } from './dto/visit.dto';
import { FieldVisitsService } from './field-visits.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'CEO', 'CASE_WORKER')
@Controller('field-visits')
export class FieldVisitsController {
  constructor(private readonly visits: FieldVisitsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.visits.list(user);
  }

  @Post()
  create(@Body() dto: CreateVisitDto, @CurrentUser() user: AuthUser) {
    return this.visits.create(dto, user);
  }

  @Get('stats')
  stats(
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.visits.stats(days, user);
  }

  @Get(':id')
  report(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.visits.report(id, user);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVisitDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.visits.update(id, dto, user);
  }

  @Post(':id/close')
  close(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.visits.close(id, user);
  }
}
