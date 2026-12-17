// Porto Prime | Recuperação por e-mail, sem publicar o código na API.
import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { BadRequestException, HttpException, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { createRecoverySender, emailLogin, safeMailCode } from './recovery-mail.js';
import type { RecoverySender } from './recovery-mail.js';

const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ttl = 15 * 60_000;
const attempts = new Map<string, { count: number; end: number }>();
const unavailable = () => new ServiceUnavailableException('Recuperação indisponível no momento. Tente novamente mais tarde.');
const invalid = () => new BadRequestException('Código inválido ou expirado.');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const hashCode = (code: string) => digest('porto-reset-v1|' + code);
const binding = (id: string, email: string, code: string) => digest(JSON.stringify([id, email, code]));
type Target = { id: string; email: string; deleted: Date | null; status: string };

function limit(key: string, max: number) {
  const now = Date.now();
  if (attempts.size >= 4096) {
    for (const [k, state] of attempts) if (now >= state.end) attempts.delete(k);
  }
  let state = attempts.get(key);
  if (!state || now >= state.end) {
    if (!state && attempts.size >= 8192) throw unavailable();
    state = {count:0, end:now + 10 * 60_000};
    attempts.set(key, state);
  }
  if (++state.count > max) throw new HttpException('Aguarde antes de tentar novamente.', 429);
}

let active: Promise<RecoverySender> | undefined;
let checkedAt = 0;
async function verifiedSender() {
  if (!active || Date.now() - checkedAt > 120_000) {
    checkedAt = Date.now();
    active = (async () => {
      const sender = createRecoverySender(emailLogin(process.env));
      await sender.verify();
      return sender;
    })();
  }
  try { return await active; }
  catch (error) {
    active = undefined;
    console.error('[Senha] Serviço de e-mail indisponível', safeMailCode(error));
    throw unavailable();
  }
}

async function reserve(db: PrismaService, email: string, code: string) {
  return db.$transaction(async tx => {
    // O bloqueio dura apenas a reserva no banco. O SMTP roda fora da transação.
    const [target] = await tx.$queryRaw<Target[]>`
      SELECT "id", "email", "status"::text AS status, "adminDeletedAt" AS deleted
      FROM "User" WHERE "email" = ${email} FOR UPDATE`;
    if (!target || target.deleted || ['BLOCKED','SUSPENDED'].includes(target.status)) return;
    const userId = target.id;
    const now = Date.now();
    await tx.passwordResetToken.deleteMany({where:{userId, expiresAt:{lte:new Date(now)}}});
    const recent = await tx.passwordResetToken.findMany({
      where:{userId, createdAt:{gte:new Date(now - ttl)}},
      select:{createdAt:true}, orderBy:{createdAt:'desc'}, take:5,
    });
    if (recent.length >= 5 || (recent.length && recent[0].createdAt.getTime() > now - 60_000)) return;
    const row = await tx.passwordResetToken.create({
      data:{ id:binding(userId, target.email, code), userId,
        tokenHash:hashCode(code), createdAt:new Date(now), expiresAt:new Date(now + ttl) },
      select:{id:true, createdAt:true},
    });
    return { ...row, userId, email:target.email };
  });
}

export async function requestRecovery(db: PrismaService, address: string, ip: string) {
  const email = address.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(email)) {
    throw new BadRequestException('Confira o e-mail.');
  }
  limit('mail:' + ip, 30);
  const sender = await verifiedSender();
  const code = Array.from(randomBytes(16), n => alphabet[n & 31]).join('');
  const started = Date.now();
  const row = await reserve(db, email, code);
  if (row) {
    try {
      // Aguardar a aceitação do único destinatário. Não registrar endereço ou código.
      try { await sender.send(row.email, code); }
      catch (error) {
        const status = (error as {responseCode?: number})?.responseCode ?? 0;
        if (status < 400 || status >= 500) throw error;
        await delay(700);
        await sender.send(row.email, code);
      }
    } catch (error) {
      active = undefined;
      console.error('[Senha] Envio recusado', safeMailCode(error));
      await db.passwordResetToken.deleteMany({where:{id:row.id,usedAt:null}});
      // Não informar se o endereço específico foi recusado.
      if (!/^(EENVELOPE|MAIL_REJECTED)/.test(safeMailCode(error))) throw unavailable();
    }
    // Retire o código anterior somente se a nova reserva ainda existir.
    const current = await db.passwordResetToken.findUnique({where:{id:row.id}, select:{id:true}});
    if (current) {
      await db.passwordResetToken.updateMany({
        where:{userId:row.userId, usedAt:null, createdAt:{lt:row.createdAt}},
        data:{usedAt:new Date()},
      });
      console.info('[Senha] Mensagem aceita pelo servidor SMTP.');
    }
  }
  // Mesma resposta para solicitação, conta inexistente, conta removida ou intervalo de reenvio.
  await delay(Math.max(0, 2200 - (Date.now() - started)));
  return {success:true, recovery:'email-code-v1'};
}

export async function redeemRecovery(
  db: PrismaService, token: string, password: string, ip: string, hashPassword: (value: string) => string,
) {
  limit('confirm:' + ip, 30);
  if (token.length > 64) throw invalid();
  const code = token.trim().toUpperCase().replace(/[\s-]/g,'');
  if (code.length !== 16 || Array.from(code).some(c=>!alphabet.includes(c))) throw invalid();
  if (password.length < 8 || password.length > 128 || !password.trim()) {
    throw new BadRequestException('A senha deve ter entre 8 e 128 caracteres.');
  }
  const tokenHash = hashCode(code);
  const row = await db.passwordResetToken.findUnique({where:{tokenHash}});
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) throw invalid();
  await db.$transaction(async tx => {
    const [target] = await tx.$queryRaw<Target[]>`
      SELECT "id", "email", "status"::text AS status, "adminDeletedAt" AS deleted
      FROM "User" WHERE "id" = ${row.userId} FOR UPDATE`;
    if (!target || target.deleted || ['BLOCKED','SUSPENDED'].includes(target.status) ||
        binding(target.id, target.email, code) !== row.id) throw invalid();
    const now = new Date();
    const claimed = await tx.passwordResetToken.updateMany({
      where:{id:row.id,userId:target.id,tokenHash,usedAt:null,expiresAt:{gt:now}}, data:{usedAt:now},
    });
    if (claimed.count !== 1) throw invalid();
    await tx.user.update({where:{id:target.id},data:{passwordHash:hashPassword(password)}});
    await tx.passwordResetToken.updateMany({where:{userId:target.id,usedAt:null},data:{usedAt:now}});
    await tx.authSession.deleteMany({where:{userId:target.id}});
  });
  return {success:true};
}
