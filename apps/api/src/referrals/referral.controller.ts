import { Body,Controller,Get,Headers,Param,Patch,Header } from '@nestjs/common';
import { ReferralService } from './referral.service.js';
import { referralCode } from './referral.rules.js';
@Controller('referrals')
export class ReferralController {
 constructor(private service:ReferralService){}
 @Get('campaign') async campaign(){const c=await this.service.config();return {enabled:c.enabled,inviterCents:c.inviterCents,inviteeCents:c.inviteeCents,target:c.target,days:c.days};}
 @Get('mine') mine(@Headers('authorization') token?:string){return this.service.mine(token);}
 @Get('admin') admin(@Headers('authorization') token?:string){return this.service.admin(token);}
 @Patch('admin') save(@Body() body:unknown,@Headers('authorization') token?:string){return this.service.save(body,token);}
 @Get('invite/:code') @Header('Content-Type','text/html; charset=utf-8') @Header('Cache-Control','no-store')
 invite(@Param('code') value:string){const code=referralCode(value);return `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Indique & Ganhe · Porto Prime</title><body style="font-family:system-ui;background:#eff6f4;color:#073d3b;padding:32px"><main style="max-width:440px;margin:8vh auto;background:white;padding:32px;border-radius:28px"><small>PORTO PRIME · MOTOBOY</small><h1>Um convite para ir mais longe.</h1><p>Cadastre-se como motoboy com o código abaixo. As condições da campanha serão confirmadas no cadastro.</p><h2>${code}</h2><a style="display:block;background:#00615c;color:white;padding:18px;border-radius:16px;text-align:center;text-decoration:none" href="portoprime://invite?code=${code}">Abrir no aplicativo</a><p>Já instalou o Porto Prime? Toque acima e faça seu cadastro. Se ainda não instalou, guarde o código e informe-o no campo de indicação ao se cadastrar.</p></main></body></html>`;}
}
