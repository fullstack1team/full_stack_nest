
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';

describe('PrismaService startup recovery', () => {
  let service: PrismaService;
  const connect = jest.fn(async () => {});

  const createError = (code: string) =>
    new Prisma.PrismaClientInitializationError(
      'Simulated database connection error',
      '6.4.1',
      code,
    );

  beforeEach(() => {
    jest.useFakeTimers();
    connect.mockReset();
    connect.mockResolvedValue(undefined);

    service = Object.create(PrismaService.prototype, {
      $connect: {
        value: connect,
      },
      logger: {
        value: {
          log: jest.fn(),
          warn: jest.fn(),
          error: jest.fn(),
        },
      },
    }) as PrismaService;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('connects successfully on the first attempt', async () => {
    await service.onModuleInit();

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it.each(['P1001', 'P1002'])(
    'retries after %s and connects successfully',
    async (code) => {
      connect.mockRejectedValueOnce(createError(code));

      const result = service.onModuleInit();

      await jest.advanceTimersByTimeAsync(4999);
      expect(connect).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(1);
      await result;

      expect(connect).toHaveBeenCalledTimes(2);
    },
  );

  it('throws after five failed attempts', async () => {
    const error = createError('P1001');
    connect.mockRejectedValue(error);

    const result = service.onModuleInit();
    const assertion = expect(result).rejects.toBe(error);

    await jest.runAllTimersAsync();
    await assertion;

    expect(connect).toHaveBeenCalledTimes(5);
  });

  it('does not retry non-transient errors', async () => {
    const error = createError('P1000');
    connect.mockRejectedValue(error);

    await expect(service.onModuleInit()).rejects.toBe(error);

    expect(connect).toHaveBeenCalledTimes(1);
  });
});
