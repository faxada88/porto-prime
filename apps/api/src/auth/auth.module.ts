import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { CourierCertificateController } from './courier-certificate.controller.js';
import { CpfHubService } from './cpfhub.service.js';
import { AuthService } from './auth.service.js';

@Module({
  controllers: [AuthController, CourierCertificateController],
  providers: [AuthService, CpfHubService],
  exports: [AuthService],
})
export class AuthModule {}
