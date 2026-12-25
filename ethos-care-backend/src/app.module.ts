import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CasesModule } from './cases/cases.module';
import { LocationsModule } from './locations/locations.module';
import { PartnersModule } from './partners/partners.module';
import { ServicesModule } from './services/services.module';
import { DocumentTypesModule } from './document-types/document-types.module';
import { AuthModule } from './auth/auth.module';
import { FamiliesController } from './families/families.controller';
import { PrismaModule } from './prisma/prisma.module';
import { FamiliesService } from './families/families.service';
import { StatsModule } from './stats/stats.module';
import { SearchModule } from './search/search.module';
import { UsersModule } from './users/users.module';
import { NewsModule } from './news/news.module';
import { PublicModule } from './public/public.module';
import { CmsModule } from './cms/cms.module';
import { FieldVisitsModule } from './field-visits/field-visits.module';
import {
  RateLimitMiddleware,
  AuthRateLimitMiddleware,
} from './common/rate-limit.middleware';

@Module({
  imports: [
    CasesModule,
    LocationsModule,
    PartnersModule,
    ServicesModule,
    DocumentTypesModule,
    AuthModule,
    PrismaModule,
    StatsModule,
    SearchModule,
    UsersModule,
    NewsModule,
    PublicModule,
    CmsModule,
    FieldVisitsModule,
  ],
  controllers: [AppController, FamiliesController],
  providers: [AppService, FamiliesService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Strict rate limit on login endpoint (5 req/min per IP)
    // Nest adds the global /api prefix itself; including it here skips /api/auth/login.
    consumer.apply(AuthRateLimitMiddleware).forRoutes({
      path: 'auth/login',
      method: RequestMethod.POST,
    });
    // Separate read (300/min) and write (60/min) budgets per client IP.
    consumer.apply(RateLimitMiddleware).forRoutes('*');
  }
}
