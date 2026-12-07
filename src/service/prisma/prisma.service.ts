import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    const maxAttempts = 5;
    const retryDelay = 5000;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        this.logger.log('Database connected successfully');
        return;
      } catch (error) {
        const retryable =
          error instanceof Prisma.PrismaClientInitializationError &&
          (error.errorCode === 'P1001' || error.errorCode === 'P1002');

        if (!retryable || attempt === maxAttempts) {
          this.logger.error('Database connection failed');
          throw error;
        }

        this.logger.warn(
          `Database connection failed (${attempt}/${maxAttempts}). Retrying in 5 seconds...`,
        );

        await new Promise<void>((resolve) => setTimeout(resolve, retryDelay));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
