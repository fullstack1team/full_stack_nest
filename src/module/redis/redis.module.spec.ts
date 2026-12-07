
import { EventEmitter } from 'node:events';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { createClient } from 'redis';
import { RedisModule } from './redis.module';

jest.mock('redis', () => ({
  createClient: jest.fn(),
}));

jest.mock(
  'src/service/redis/redis.service',
  () => ({
    RedisService: class RedisService {},
  }),
  { virtual: true },
);

describe('RedisModule startup recovery', () => {
  const createClientMock = jest.mocked(createClient);

  const provider = Reflect.getMetadata(
    'providers',
    RedisModule,
  ).find(
    (item: { provide?: string }) =>
      item.provide === 'REDIS_CLIENT',
  );

  const config = {
    get: jest.fn().mockReturnValue('redis://127.0.0.1:6379'),
  } as unknown as ConfigService;

  let client: EventEmitter & {
    connect: jest.Mock;
  };

  const getReconnectStrategy = () =>
    createClientMock.mock.calls[0][0]?.socket
      ?.reconnectStrategy as (
      retries: number,
      cause: Error,
    ) => number | Error | false;

  beforeEach(() => {
    createClientMock.mockReset();

    client = Object.assign(new EventEmitter(), {
      connect: jest.fn().mockResolvedValue(undefined),
    });

    createClientMock.mockReturnValue(
      client as unknown as ReturnType<typeof createClient>,
    );

    jest.spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    jest.spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    jest.spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('connects successfully', async () => {
    const result = await provider.useFactory(config);

    expect(client.connect).toHaveBeenCalledTimes(1);
    expect(result).toBe(client);
  });

  it('limits initial connection retries', async () => {
    await provider.useFactory(config);

    const strategy = getReconnectStrategy();
    const error = new Error('Connection failed');

    expect(strategy(0, error)).toBe(1000);
    expect(strategy(4, error)).toBe(5000);
    expect(strategy(5, error)).toBeInstanceOf(Error);
  });

  it('continues reconnecting after initial success', async () => {
    await provider.useFactory(config);

    client.emit('ready');

    const strategy = getReconnectStrategy();

    expect(strategy(10, new Error())).toBe(5000);
    expect(strategy(100, new Error())).toBe(5000);
  });

  it('handles Redis error events', async () => {
    await provider.useFactory(config);

    expect(() => {
      client.emit('error', new Error('Socket closed'));
    }).not.toThrow();
  });

  it('propagates initial connection failure', async () => {
    const error = new Error('Redis unavailable');

    client.connect.mockRejectedValueOnce(error);

    await expect(
      provider.useFactory(config),
    ).rejects.toBe(error);
  });
});
