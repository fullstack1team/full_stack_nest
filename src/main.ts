import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupSwagger } from './config/swagger.config';
import cookieParser from 'cookie-parser';
import { Logger, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
  });

  // swagger 설정 추가
  setupSwagger(app);

  app.use(cookieParser());

  // CORS 허용
  app.enableCors({
    origin: ['http://localhost:3000'],
    methods: ['GET', 'PUT', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // @Type 설정
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 10000);
}
bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');

  logger.error(
    `Application startup failed: ${
      error instanceof Error ? error.name : 'Unknown error'
    }`,
  );

  process.exit(1);
});
