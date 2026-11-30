import { Module } from '@nestjs/common';
import { ServicesModule } from '../../services/services.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [ServicesModule],
  controllers: [AuthController],
  providers: [AuthService, SessionsService],
})
export class AuthModule {}
