
import { ServiceUnavailableException } from '@nestjs/common';
import type { RedisClientType } from 'redis';
import { PrismaService } from '../../service/prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  const prisma = {
    $queryRaw: jest.fn(),
  };

  const redis = {
    isReady: true,
    ping: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$queryRaw.mockResolvedValue([{ result: 1 }]);
    redis.isReady = true;
    redis.ping.mockResolvedValue('PONG');

    controller = new HealthController(
      prisma as unknown as PrismaService,
      redis as unknown as RedisClientType,
    );
  });

  it('returns ok when database and Redis are healthy', async () => {
    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      database: 'up',
      redis: 'up',
    });
  });

  it('returns 503 when database is unavailable', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(
      new Error('Database unavailable'),
    );

    await expect(controller.getHealth()).rejects.toMatchObject({
      status: 503,
      response: {
        status: 'error',
        database: 'down',
        redis: 'up',
      },
    });
  });

  it('returns 503 when Redis is not ready', async () => {
    redis.isReady = false;

    await expect(controller.getHealth()).rejects.toMatchObject({
      status: 503,
      response: {
        status: 'error',
        database: 'up',
        redis: 'down',
      },
    });

    expect(redis.ping).not.toHaveBeenCalled();
  });

  it('returns 503 when Redis ping fails', async () => {
    redis.ping.mockRejectedValueOnce(
      new Error('Redis unavailable'),
    );

    await expect(controller.getHealth()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('returns 503 when database check times out', async () => {
    jest.useFakeTimers();

    try {
      prisma.$queryRaw.mockReturnValueOnce(
        new Promise(() => {}),
      );

      const result = controller.getHealth();

      const assertion = expect(result).rejects.toMatchObject({
        status: 503,
        response: {
          status: 'error',
          database: 'down',
          redis: 'up',
        },
      });

      await jest.advanceTimersByTimeAsync(2000);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});
