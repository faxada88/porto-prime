import { BadRequestException } from '@nestjs/common';
export function referralCode(value: unknown): string {
 if(typeof value !== 'string' || !/^PP[A-Z0-9]{12}$/.test(value.trim().toUpperCase())) throw new BadRequestException('Código de indicação inválido.');
 return value.trim().toUpperCase();
}
export function campaignInput(body: any) {
 if(!body || typeof body.enabled !== 'boolean') throw new BadRequestException('Informe a ativação da campanha.');
 const bounded=(key:string,min:number,max:number)=>{const n=body[key];if(typeof n!=='number'||!Number.isInteger(n)||n<min||n>max)throw new BadRequestException(`Valor inválido: ${key}`);return n;};
 const result={enabled:body.enabled, inviterCents:bounded('inviterCents',0,100000), inviteeCents:bounded('inviteeCents',0,100000), target:bounded('target',1,1000), days:bounded('days',1,365), publicApiUrl:String(body.publicApiUrl??'').trim().replace(/\/$/,'')};
 if(result.publicApiUrl){let u:URL;try{u=new URL(result.publicApiUrl);}catch{throw new BadRequestException('URL pública inválida.');}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw new BadRequestException('Use a URL HTTPS pública da API, incluindo /api.');}
 return result;
}
export function sameIdentity(a:any,b:any) {
 const digits=(v:unknown)=>String(v??'').replace(/\D/g,'');
 return a.id===b.id || (!!digits(a.document)&&digits(a.document)===digits(b.document)) || (!!digits(a.phone)&&digits(a.phone)===digits(b.phone));
}
