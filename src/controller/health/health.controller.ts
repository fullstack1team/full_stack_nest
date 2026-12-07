
import {
  Controller,
  Get,
  Header,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { RedisClientType } from 'redis';
import { PrismaService } from '../../service/prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject('REDIS_CLIENT')
    private readonly redis: RedisClientType,
  ) {}

  private async check(
    operation: () => Promise<unknown>,
  ): Promise<'up' | 'down'> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.race([
        operation(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Health check timeout')),
            2000,
          );
        }),
      ]);

      return 'up';
    } catch {
      return 'down';
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async getHealth() {
    const [database, redis] = await Promise.all([
      this.check(async () => {
        await this.prisma.$queryRaw`SELECT 1`;
      }),
      this.check(async () => {
        if (!this.redis.isReady) {
          throw new Error('Redis is not ready');
        }

        const response = await this.redis.ping();

        if (response !== 'PONG') {
          throw new Error('Unexpected Redis response');
        }
      }),
    ]);

    const healthy = database === 'up' && redis === 'up';

    const result = {
      status: healthy ? 'ok' : 'error',
      database,
      redis,
    };

    if (!healthy) {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }
}
