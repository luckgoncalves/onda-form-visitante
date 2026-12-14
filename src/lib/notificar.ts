import prisma from '@/lib/prisma';
import { sendPushToUser, type PushPayload } from '@/lib/push';
import { layoutEmail, sendEmail } from '@/lib/email/resend';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://app.ondaduracuritiba.com.br').replace(/\/$/, '');
const AZUL = '#11187e';

export type Aviso = PushPayload & {
  /** Assunto do e-mail */
  assunto: string;
  /** Frase de abertura do e-mail (depois do "Olá, Fulano!") */
  texto: string;
  /** Quadro em destaque, ex.: [['Ministério', 'Tecnologia'], ['Culto', 'Sáb, 05/12 às 19h']] */
  detalhes?: [rotulo: string, valor: string][];
  /** Orientação depois do quadro */
  complemento?: string;
  /** Texto do botão que abre o app */
  acao: string;
};

function escapar(texto: string) {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function corpoEmail(nome: string, aviso: Pick<Aviso, 'texto' | 'detalhes' | 'complemento' | 'acao'>, link: string) {
  const paragrafo = (t: string) => `<p style="margin: 0 0 16px;">${escapar(t)}</p>`;
  const detalhes = aviso.detalhes?.length
    ? `<table role="presentation" style="width: 100%; border-collapse: collapse; margin: 8px 0 24px; background-color: #f3f4fb; border-radius: 12px;">
        ${aviso.detalhes
          .map(
            ([rotulo, valor], i) => `<tr>
              <td style="padding: ${i === 0 ? '18px' : '6px'} 20px ${i === aviso.detalhes!.length - 1 ? '18px' : '6px'}; font-size: 13px; color: #5b6478; text-transform: uppercase; letter-spacing: 0.04em; white-space: nowrap; vertical-align: top; width: 1%;">${escapar(rotulo)}</td>
              <td style="padding: ${i === 0 ? '18px' : '6px'} 20px ${i === aviso.detalhes!.length - 1 ? '18px' : '6px'} 0; font-size: 16px; font-weight: 700; color: #0e1024;">${escapar(valor)}</td>
            </tr>`
          )
          .join('')}
      </table>`
    : '';

  return layoutEmail(`
    <p style="margin: 0 0 16px; font-size: 18px; font-weight: 700; color: #0e1024;">Olá, ${escapar(nome)}!</p>
    ${paragrafo(aviso.texto)}
    ${detalhes}
    ${aviso.complemento ? paragrafo(aviso.complemento) : ''}
    <table role="presentation" style="border-collapse: collapse; margin: 8px 0 24px;">
      <tr>
        <td style="border-radius: 12px; background-color: ${AZUL};">
          <a href="${link}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 12px;">${escapar(aviso.acao)}</a>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 24px; font-size: 13px; color: #5b6478;">Se o botão não abrir, acesse <a href="${link}" style="color: ${AZUL};">${link.replace(/^https?:\/\//, '')}</a></p>
    <p style="margin: 0;">Equipe Onda Dura</p>
  `);
}

/**
 * Avisa por push (quem ativou as notificações) e por e-mail (todos).
 * Nunca lança erro. Aguarde a chamada: na Vercel o que roda depois da resposta pode ser interrompido.
 */
export async function notificar(userIds: string[], aviso: Aviso) {
  const ids = Array.from(new Set(userIds));
  if (!ids.length) return;

  const { title, body, url, icon } = aviso;
  try {
    const pessoas = await prisma.users.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
    const link = `${APP_URL}${url || '/'}`;

    await Promise.allSettled(
      pessoas.flatMap((p) => [
        sendPushToUser(p.id, { title, body, url, icon }),
        sendEmail({
          to: p.email,
          subject: aviso.assunto,
          html: corpoEmail(p.name.trim().split(/\s+/)[0], aviso, link),
        }),
      ])
    );
  } catch (error) {
    console.error('Erro ao notificar:', error);
  }
}
