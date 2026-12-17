// Porto Prime | Envio de recuperação de senha. Nenhuma credencial no aplicativo.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

export type EmailLogin = { host: string; port: number; user: string; pass: string; from: string; };
type Smtp = {
  verify(): Promise<unknown>;
  sendMail(message: Record<string, unknown>): Promise<{ accepted: unknown[]; rejected?: unknown[] }>;
};
type Factory = { createTransport(options: Record<string, unknown>): Smtp };
export type RecoverySender = { verify(): Promise<unknown>; send(to: string, code: string): Promise<void> };

export function emailLogin(env: NodeJS.ProcessEnv, overrideFile?: string): EmailLogin {
  const custom = env.RECOVERY_SMTP_USER || env.RECOVERY_SMTP_HOST || env.RECOVERY_SMTP_PASS;
  const user = (custom ? env.RECOVERY_SMTP_USER : env.SMTP_USER || env.SMTP_USERNAME)?.trim();
  const pass = custom ? env.RECOVERY_SMTP_PASS : env.SMTP_PASS || env.SMTP_PASSWORD;
  const host = (custom ? env.RECOVERY_SMTP_HOST : env.SMTP_HOST)?.trim().toLowerCase();
  const port = custom ? env.RECOVERY_SMTP_PORT : env.SMTP_PORT;
  const from = (custom ? env.RECOVERY_SMTP_FROM : env.SMTP_FROM || env.MAIL_FROM)?.trim();
  if (!overrideFile && user && pass) {
    const gmail = host === 'smtp.gmail.com' || (!host && /@gmail\.com$/i.test(user || ''));
    if (!user || !pass || (!host && !gmail)) throw new Error('SMTP_INCOMPLETE');
    return {
      host: host || 'smtp.gmail.com', port: Number(port || (gmail ? 465 : 587)), user,
      pass: gmail ? pass.replace(/\s/g,'') : pass,
      from: from?.match(/<([^<>]+)>$/)?.[1] || from || user,
    };
  }
  if (process.platform !== 'win32' || !env.LOCALAPPDATA) throw new Error('SMTP_MISSING');
  const file = overrideFile || join(env.LOCALAPPDATA, 'PortoPrime', 'recuperacao-gmail-v1.json');
  let record: { email: string; encrypted: string };
  try {
    record = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/,''));
  } catch { throw new Error('SMTP_MISSING'); }
  if (!/^[a-z\d._%+-]+@gmail\.com$/i.test(record.email) ||
      !/^[a-fA-F0-9]{40,8192}$/.test(record.encrypted)) throw new Error('SMTP_INVALID');
  // A senha de app é protegida pelo Windows e só é aberta com o mesmo usuário.
  const script = "$ErrorActionPreference='Stop'; $enc = [Console]::In.ReadToEnd().Trim(); " +
    "$sec = ConvertTo-SecureString -String $enc; " +
    "[Console]::Out.Write(([System.Net.NetworkCredential]::new('',$sec)).Password)";
  let password: string;
  try {
    const ps = join(env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    password = execFileSync(ps, ['-NoProfile','-NonInteractive','-Command',script], {
      input: record.encrypted, encoding:'utf8', windowsHide:true, timeout:12000,
      stdio:['pipe','pipe','ignore'],
    }).replace(/\s/g,'');
  } catch { throw new Error('SMTP_DECRYPT'); }
  if (!/^[a-zA-Z0-9]{16}$/.test(password)) throw new Error('SMTP_APP_PASSWORD');
  return { host:'smtp.gmail.com',port:465,user:record.email,pass:password,from:record.email };
}

export function createRecoverySender(c: EmailLogin, factory?: Factory): RecoverySender {
  const address = /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/;
  if (!c.pass || !c.user || !address.test(c.from) || !/^[a-zA-Z0-9.-]+$/.test(c.host) ||
      !Number.isInteger(c.port) || c.port < 1 || c.port > 65535) throw new Error('SMTP_INVALID');
  const lib = factory || createRequire(import.meta.url)('nodemailer') as Factory;
  const mail = lib.createTransport({
    host: c.host, port: c.port, secure: c.port === 465, requireTLS: c.port !== 465,
    auth: { user:c.user, pass:c.pass }, tls: { minVersion:'TLSv1.2', rejectUnauthorized:true },
    connectionTimeout:7000, greetingTimeout:6500, socketTimeout:11000, dnsTimeout:5000,
    disableFileAccess:true, disableUrlAccess:true, logger:false, debug:false,
  });
  return {
    verify: () => mail.verify(),
    async send(to, code) {
      if (!address.test(to) || !/^[A-Z2-9]{16}$/.test(code)) throw new Error('INVALID_MAIL_INPUT');
      const formatted = code.match(/.{4}/g)!.join('-');
      const result = await mail.sendMail({
        from: {name:'Porto Prime Delivery',address:c.from}, to: {address:to,name:''},
        subject:'Seu código para redefinir a senha do Porto Prime',
        text: [
          'Porto Prime Delivery', '', 'Seu código de uso único para redefinir a senha é', formatted, '',
          'No app, acesse Conta → Entrar na minha conta → Esqueci minha senha → Já tenho um código.',
          'Digite o código e escolha uma nova senha. Ele expira em 15 minutos.',
          'Não compartilhe este código. Se você não fez esse pedido, ignore este e-mail. Sua senha continua a mesma.',
        ].join('\n'),
        html: [
          '<div lang="pt-BR" style="font-family:Arial,sans-serif;background:#eef5f5;padding:24px 12px;color:#123046">',
          '<div style="max-width:480px;margin:auto;background:#fff;border-radius:18px;padding:24px">',
          '<b style="color:#00675f">PORTO PRIME DELIVERY</b>',
          '<h2>Redefina sua senha</h2><p>Use este código no aplicativo em até <b>15 minutos</b>.</p>',
          '<p style="background:#e4f5f2;color:#00564f;padding:16px 4px;text-align:center;font:700 19px monospace;border-radius:12px">' + formatted + '</p>',
          '<p>Em <b>Conta</b>, toque em <b>Entrar na minha conta</b>, depois em <b>Esqueci minha senha</b>. Se já saiu da tela, toque em <b>Já tenho um código</b>.</p>',
          '<p>Escolha uma nova senha. O código só funciona uma vez. Não o compartilhe com ninguém.</p>',
          '<p style="font-size:13px;color:#556877">Se você não pediu a troca, ignore este e-mail. Sua senha continua a mesma.</p>',
          '</div></div>',
        ].join(''),
      });
      if (result.accepted?.length !== 1 || result.rejected?.length) throw new Error('MAIL_REJECTED');
    },
  };
}

export function safeMailCode(error: unknown): string {
  const e = error as {code?: string; message?: string; responseCode?: number};
  const kind = e?.code || e?.message || '';
  const code = /^(EAUTH|ECONNECTION|ECONNRESET|ECONNREFUSED|EENVELOPE|ETIMEDOUT|EDNS|ENOTFOUND|ESOCKET|ETLS|EMESSAGE|SMTP_[A-Z_]+|MAIL_REJECTED|INVALID_MAIL_INPUT)$/.test(kind) ? kind : 'SMTP_ERROR';
  return code + (Number.isInteger(e?.responseCode) ? ' ' + String(e.responseCode) : '');
}
