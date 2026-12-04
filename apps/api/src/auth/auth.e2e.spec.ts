import { spawnSync } from 'child_process';
import path from 'path';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';

const describeDatabase =
  process.env.TASK01_E2E === '1' ? describe : describe.skip;

jest.setTimeout(120_000);

describeDatabase('Users and login hardening (e2e)', () => {
  const owner = {
    name: 'Task 01 Owner',
    email: 'task01-owner@example.com',
    password: 'OwnerPassword123!',
  };
  const staffPassword = 'StaffPassword123!';
  const prisma = new PrismaClient();
  let app: INestApplication<App>;
  let ownerAccessToken: string;
  let staffId: string;

  const api = () => request(app.getHttpServer());
  const data = <T>(response: { body: { data: T } }) => response.body.data;
  const containsSecret = (value: unknown) =>
    /"(?:password|tokenHash|hashedRefreshToken)"\s*:/.test(
      JSON.stringify(value),
    );

  async function login(email: string, password: string) {
    let response = await api().post('/auth/login').send({ email, password });
    if (response.status === 429) {
      // TASK-12: login is limited to 10/min per IP; this suite logs in more often.
      await new Promise((r) => setTimeout(r, 61_000));
      response = await api().post('/auth/login').send({ email, password });
    }
    expect(response.status).toBe(200);
    expect(containsSecret(response.body)).toBe(false);
    return data<{ accessToken: string; refreshToken: string }>(response);
  }

  beforeAll(async () => {
    const apiRoot = path.resolve(__dirname, '../..');
    const bootstrapEnv = {
      ...process.env,
      BOOTSTRAP_OWNER_NAME: owner.name,
      BOOTSTRAP_OWNER_EMAIL: owner.email,
      BOOTSTRAP_OWNER_PASSWORD: owner.password,
    };
    const bootstrapCommand =
      process.platform === 'win32'
        ? {
            command: process.env.ComSpec ?? 'cmd.exe',
            args: ['/d', '/s', '/c', 'pnpm bootstrap:owner'],
          }
        : { command: 'pnpm', args: ['bootstrap:owner'] };

    const firstBootstrap = spawnSync(
      bootstrapCommand.command,
      bootstrapCommand.args,
      {
        cwd: apiRoot,
        env: bootstrapEnv,
        encoding: 'utf8',
      },
    );
    expect(firstBootstrap.status).toBe(0);

    const secondBootstrap = spawnSync(
      bootstrapCommand.command,
      bootstrapCommand.args,
      {
        cwd: apiRoot,
        env: bootstrapEnv,
        encoding: 'utf8',
      },
    );
    expect(secondBootstrap.status).toBe(1);
    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(1);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    ownerAccessToken = (await login(owner.email, owner.password)).accessToken;

    const createStaff = await api()
      .post('/users')
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({
        fullName: 'Task 01 Staff',
        email: 'task01-staff@example.com',
        password: staffPassword,
      });
    expect(createStaff.status).toBe(201);
    expect(containsSecret(createStaff.body)).toBe(false);
    staffId = data<{ id: string }>(createStaff).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('lets only an Owner list, create, read, edit and reset users', async () => {
    const staff = await login('task01-staff@example.com', staffPassword);
    const staffAuth = { Authorization: `Bearer ${staff.accessToken}` };

    const forbiddenAttempts = [
      () => api().get('/users').set(staffAuth),
      () => api().get(`/users/${staffId}`).set(staffAuth),
      () =>
        api().post('/users').set(staffAuth).send({
          fullName: 'Forbidden Owner',
          email: 'forbidden-owner@example.com',
          password: 'Forbidden123!',
          role: 'ADMIN',
        }),
      () =>
        api().patch(`/users/${staffId}`).set(staffAuth).send({ role: 'ADMIN' }),
      () =>
        api()
          .post(`/users/${staffId}/reset-password`)
          .set(staffAuth)
          .send({ newPassword: 'Forbidden123!' }),
    ];

    for (const attempt of forbiddenAttempts) {
      expect((await attempt()).status).toBe(403);
    }

    const list = await api()
      .get('/users')
      .set('Authorization', `Bearer ${ownerAccessToken}`);
    expect(list.status).toBe(200);
    expect(containsSecret(list.body)).toBe(false);

    const edit = await api()
      .patch(`/users/${staffId}`)
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({ fullName: 'Updated Task 01 Staff' });
    expect(edit.status).toBe(200);

    const reset = await api()
      .post(`/users/${staffId}/reset-password`)
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({ newPassword: staffPassword });
    expect(reset.status).toBe(201);
    expect(containsSecret(reset.body)).toBe(false);
  });

  it('prevents an Owner from demoting or deactivating themself', async () => {
    const me = await api()
      .get('/users/me')
      .set('Authorization', `Bearer ${ownerAccessToken}`);
    const ownerId = data<{ id: string }>(me).id;

    for (const update of [{ role: 'EMPLOYEE' }, { isActive: false }]) {
      const response = await api()
        .patch(`/users/${ownerId}`)
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send(update);
      expect(response.status).toBe(409);
    }
  });

  it('normalizes email addresses for create, login and uniqueness', async () => {
    const created = await api()
      .post('/users')
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({
        fullName: 'Case Staff',
        email: 'Staff@X.com',
        password: staffPassword,
      });
    expect(created.status).toBe(201);
    expect(data<{ email: string }>(created).email).toBe('staff@x.com');

    expect(
      (
        await api().post('/auth/login').send({
          email: 'STAFF@x.com',
          password: staffPassword,
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await api()
          .post('/users')
          .set('Authorization', `Bearer ${ownerAccessToken}`)
          .send({
            fullName: 'Duplicate Case Staff',
            email: 'staff@X.com',
            password: staffPassword,
          })
      ).status,
    ).toBe(409);
  });

  it('invalidates access, refresh and login when a Staff user is disabled', async () => {
    const created = await api()
      .post('/users')
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({
        fullName: 'Disabled Staff',
        email: 'disabled-staff@example.com',
        password: staffPassword,
      });
    const id = data<{ id: string }>(created).id;
    const tokens = await login('disabled-staff@example.com', staffPassword);

    expect(
      (
        await api()
          .patch(`/users/${id}`)
          .set('Authorization', `Bearer ${ownerAccessToken}`)
          .send({ isActive: false })
      ).status,
    ).toBe(200);

    expect(
      (
        await api()
          .get('/products')
          .set('Authorization', `Bearer ${tokens.accessToken}`)
      ).status,
    ).toBe(401);
    expect(
      (
        await api()
          .post('/auth/refresh')
          .send({ refreshToken: tokens.refreshToken })
      ).status,
    ).toBe(401);
    expect(
      (
        await api().post('/auth/login').send({
          email: 'disabled-staff@example.com',
          password: staffPassword,
        })
      ).status,
    ).toBe(401);
  });

  it('revokes a refresh token on logout', async () => {
    const tokens = await login(owner.email, owner.password);
    expect(
      (
        await api()
          .post('/auth/logout')
          .send({ refreshToken: tokens.refreshToken })
      ).status,
    ).toBe(204);
    expect(
      (
        await api()
          .post('/auth/refresh')
          .send({ refreshToken: tokens.refreshToken })
      ).status,
    ).toBe(401);
  });

  it('detects delayed rotation replay and revokes the replacement token', async () => {
    const tokenA = (await login(owner.email, owner.password)).refreshToken;
    const rotated = await api()
      .post('/auth/refresh')
      .send({ refreshToken: tokenA });
    expect(rotated.status).toBe(200);
    const tokenB = data<{ refreshToken: string }>(rotated).refreshToken;

    jest.useFakeTimers({
      now: Date.now() + 31_000,
      doNotFake: [
        'nextTick',
        'setImmediate',
        'clearImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'queueMicrotask',
        'hrtime',
        'performance',
      ],
    });
    try {
      expect(
        (await api().post('/auth/refresh').send({ refreshToken: tokenA }))
          .status,
      ).toBe(401);
      expect(
        (await api().post('/auth/refresh').send({ refreshToken: tokenB }))
          .status,
      ).toBe(401);
    } finally {
      jest.useRealTimers();
    }
  });

  it('allows exactly one of two simultaneous refreshes', async () => {
    const token = (await login(owner.email, owner.password)).refreshToken;
    const results = await Promise.all([
      api().post('/auth/refresh').send({ refreshToken: token }),
      api().post('/auth/refresh').send({ refreshToken: token }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 401]);

    const winner = results.find((result) => result.status === 200)!;
    expect(
      (
        await api()
          .post('/auth/refresh')
          .send({
            refreshToken: data<{ refreshToken: string }>(winner).refreshToken,
          })
      ).status,
    ).toBe(200);
  });

  it('keeps two device sessions independent', async () => {
    const deviceA = await login(owner.email, owner.password);
    const deviceB = await login(owner.email, owner.password);

    expect(
      (
        await api()
          .post('/auth/refresh')
          .send({ refreshToken: deviceA.refreshToken })
      ).status,
    ).toBe(200);
    expect(
      (
        await api()
          .post('/auth/refresh')
          .send({ refreshToken: deviceB.refreshToken })
      ).status,
    ).toBe(200);
  });

  it('keeps existing protected modules available to Owner and Staff', async () => {
    const staff = await login('task01-staff@example.com', staffPassword);

    for (const token of [ownerAccessToken, staff.accessToken]) {
      for (const route of ['/products', '/orders', '/batches']) {
        expect(
          (await api().get(route).set('Authorization', `Bearer ${token}`))
            .status,
        ).toBe(200);
      }
    }
  });
});
