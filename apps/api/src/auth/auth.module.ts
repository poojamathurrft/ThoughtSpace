import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { Env } from '../config/env';

@Module({
  imports: [JwtModule.registerAsync({
    global: true,
    inject: [ConfigService],
    useFactory: (cfg: ConfigService<Env, true>) => ({
      secret: cfg.get('JWT_SECRET', { infer: true }),
      signOptions: { expiresIn: cfg.get('JWT_EXPIRES_IN', { infer: true }) as any },
    }),
  })],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
