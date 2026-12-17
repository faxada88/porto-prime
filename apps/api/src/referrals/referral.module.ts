import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { ReferralService } from './referral.service.js';
import { ReferralController } from './referral.controller.js';
@Module({imports:[AuthModule,RealtimeModule],providers:[ReferralService],controllers:[ReferralController]})
export class ReferralModule {}
