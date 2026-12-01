import prisma from '@/lib/prisma';
import { sendPushToUser, type PushPayload } from '@/lib/push';
import { sendFormConfirmationEmail } from '@/lib/email/resend';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://app.ondaduracuritiba.com.br').replace(/\/$/, '');

export type Aviso = PushPayload & {
  /** Assunto do e-mail */
  assunto: string;
  /** Texto do e-mail (depois do "Olá, Fulano") */
  texto: string;
  /** Rótulo do link para o app no fim do e-mail */
  acao: string;
};

/**
 * Avisa por push (quem ativou as notificações) e por e-mail (todos).
 * Nunca lança erro. Aguarde a chamada: na Vercel o que roda depois da resposta pode ser interrompido.
 */
export async function notificar(userIds: string[], aviso: Aviso) {
  const ids = Array.from(new Set(userIds));
  if (!ids.length) return;

  const { assunto, texto, acao, ...push } = aviso;
  try {
    const pessoas = await prisma.users.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
    const link = `${APP_URL}${push.url || '/'}`;

    await Promise.allSettled(
      pessoas.flatMap((p) => [
        sendPushToUser(p.id, push),
        sendFormConfirmationEmail({
          to: p.email,
          subject: assunto,
          body: `Olá, ${p.name.trim().split(/\s+/)[0]}!\n\n${texto}\n\n${acao}: ${link}\n\nEquipe Onda Dura`,
        }),
      ])
    );
  } catch (error) {
    console.error('Erro ao notificar:', error);
  }
}
