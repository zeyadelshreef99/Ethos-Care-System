import {
  Controller,
  Get,
  MiddlewareConsumer,
  Module,
  NestModule,
  Post,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../app.module';

@Controller()
class ProbeController {
  @Get('cases')
  read() {
    return { ok: true };
  }

  @Post('cases/decision')
  decide() {
    return { ok: true };
  }

  @Post('auth/login')
  login() {
    return { ok: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Exercise the actual middleware bindings without starting the production DB.
    new AppModule().configure(consumer);
  }
}

describe('Rate-limit routing with the global API prefix', () => {
  let app: NestExpressApplication;
  let server: Server;

  beforeEach(async () => {
    app = await NestFactory.create<NestExpressApplication>(ProbeModule, {
      logger: false,
    });
    app.setGlobalPrefix('api');
    await app.init();
    server = app.getHttpServer();
  });

  afterEach(async () => {
    await app.close();
  });

  it('applies the five-attempt login limit to /api/auth/login', async () => {
    for (let i = 0; i < 5; i++) {
      await request(server).post('/api/auth/login').expect(201);
    }
    const blocked = await request(server).post('/api/auth/login').expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('does not let routine browsing block saving a decision', async () => {
    for (let i = 0; i < 40; i++) {
      await request(server).get('/api/cases').expect(200);
    }
    await request(server).post('/api/cases/decision').expect(201);
  });

  it('separates clients behind one trusted proxy', async () => {
    app.set('trust proxy', 1);
    for (let i = 0; i < 5; i++) {
      await request(server)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '192.0.2.1')
        .expect(201);
    }
    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '192.0.2.1')
      .expect(429);
    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '192.0.2.2')
      .expect(201);
    // Appending a forged address on the left must not evade the nearest trusted hop.
    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.1, 192.0.2.1')
      .expect(429);
  });
});
