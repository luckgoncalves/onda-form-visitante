'use server';

import bcrypt from 'bcrypt';
import { sign, verify, decode } from 'jsonwebtoken';
import prisma from '@/lib/prisma';
import { sendEmail } from '@/lib/email/resend';
import { corpoEmail } from '@/lib/notificar';

// Esqueci minha senha: o link vai por e-mail e não há tabela de tokens.
// O token é assinado com o JWT_SECRET + o hash da senha atual, então deixa de valer
// assim que a senha muda (uso único) ou depois de 1 hora.

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://app.ondaduracuritiba.com.br').replace(/\/$/, '');
const TIPO = 'redefinir-senha';

type Resultado = { ok: true } | { ok: false; erro: string };

function segredo(hashSenha: string) {
  return process.env.JWT_SECRET! + hashSenha;
}

export async function solicitarRedefinicaoSenha(email: string): Promise<Resultado> {
  const emailNormalizado = email?.trim().toLowerCase();
  if (!emailNormalizado) return { ok: false, erro: 'Informe o seu e-mail' };

  const user = await prisma.users.findUnique({
    where: { email: emailNormalizado },
    select: { id: true, name: true, email: true, password: true },
  });

  // Mesma resposta exista ou não a conta, para não revelar quais e-mails estão cadastrados
  if (!user) return { ok: true };

  const token = sign({ userId: user.id, tipo: TIPO }, segredo(user.password), { expiresIn: '1h' });
  const link = `${APP_URL}/redefinir-senha?token=${encodeURIComponent(token)}`;

  const { success } = await sendEmail({
    to: user.email,
    subject: 'Redefinição de senha - Onda Dura',
    html: corpoEmail(
      user.name.trim().split(/\s+/)[0],
      {
        texto: 'Recebemos um pedido para redefinir a senha da sua conta no App Onda Dura. Toque no botão abaixo para criar uma nova senha.',
        complemento: 'O link vale por 1 hora e só pode ser usado uma vez. Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.',
        acao: 'Criar nova senha',
      },
      link
    ),
  });

  if (!success) return { ok: false, erro: 'Não foi possível enviar o e-mail. Tente novamente.' };
  return { ok: true };
}

// Valida o token e devolve o usuário dono dele (ou null se inválido, expirado ou já usado)
async function usuarioDoToken(token: string) {
  const payload = decode(token) as { userId?: string; tipo?: string } | null;
  if (!payload?.userId || payload.tipo !== TIPO) return null;

  const user = await prisma.users.findUnique({
    where: { id: payload.userId },
    select: { id: true, password: true },
  });
  if (!user) return null;

  try {
    verify(token, segredo(user.password));
    return user;
  } catch {
    return null;
  }
}

export async function validarTokenRedefinicao(token: string): Promise<boolean> {
  return !!token && !!(await usuarioDoToken(token));
}

export async function redefinirSenha(token: string, novaSenha: string): Promise<Resultado> {
  if (!novaSenha || novaSenha.length < 6) {
    return { ok: false, erro: 'A nova senha precisa ter pelo menos 6 caracteres' };
  }

  const user = token ? await usuarioDoToken(token) : null;
  if (!user) return { ok: false, erro: 'Este link expirou ou já foi usado. Peça um novo.' };

  await prisma.users.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(novaSenha, 10), requirePasswordChange: false },
  });
  return { ok: true };
}
