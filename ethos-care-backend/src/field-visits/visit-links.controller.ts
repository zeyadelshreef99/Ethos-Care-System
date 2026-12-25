import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { JoinVisitDto, SubmitVisitCaseDto } from './dto/volunteer.dto';
import { FieldVisitsService } from './field-visits.service';

const bearer = (header?: string) => header?.replace(/^Bearer /, '');

/** مسارات المتطوع: مفتوحة بلا حساب، فلا يرجع منها أي بيانات حالات أو أسر */
@Controller('visit-links/:token')
export class VisitLinksController {
  constructor(private readonly visits: FieldVisitsService) {}

  @Get()
  info(@Param('token') token: string) {
    return this.visits.linkInfo(token);
  }

  @Get('locations')
  locations(@Param('token') token: string) {
    return this.visits.locations(token);
  }

  @Post('join')
  join(@Param('token') token: string, @Body() dto: JoinVisitDto) {
    return this.visits.join(token, dto);
  }

  @Get('me')
  me(
    @Param('token') token: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.visits.me(token, bearer(authorization));
  }

  @Post('cases')
  submit(
    @Param('token') token: string,
    @Body() dto: SubmitVisitCaseDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.visits.submit(token, bearer(authorization), dto);
  }
}
