import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import { RedisService } from 'src/service/redis/redis.service';

@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: async (config: ConfigService) => {
        const logger = new Logger('RedisClient');
        let hasConnected = false;

        const client = createClient({
          url: config.get('REDIS_URL'),
          socket: {
            connectTimeout: 5000,
            reconnectStrategy: (retries) => {
              if (!hasConnected && retries >= 5) {
                return new Error('Redis initial connection failed');
              }

              return Math.min(1000 * (retries + 1), 5000);
            },
          },
        });

        client.on('error', (error) => {
          logger.error(`Redis connection error: ${error.name}`);
        });

        client.on('ready', () => {
          hasConnected = true;
          logger.log('Redis connected successfully');
        });

        client.on('reconnecting', () => {
          logger.warn('Reconnecting to Redis...');
        });

        await client.connect();
        return client;
      },
      inject: [ConfigService],
    },
    RedisService,
  ],
  exports: ['REDIS_CLIENT', RedisService],
})
export class RedisModule {}
