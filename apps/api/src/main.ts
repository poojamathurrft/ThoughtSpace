import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  if (process.env.NODE_ENV !== 'production') {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Room for Thought API').setVersion('0.1').addCookieAuth('rft_session').build());
    SwaggerModule.setup('api/docs', app, doc);
  }
  await app.listen(app.get(ConfigService).get('PORT') ?? 3000, '0.0.0.0');
}
bootstrap();
