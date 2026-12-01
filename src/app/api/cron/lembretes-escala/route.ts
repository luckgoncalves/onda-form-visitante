import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { notificar } from '@/lib/notificar';
import { dataLocal, detalhesEscala, rotuloCulto, rotuloDia, somarDias } from '@/lib/escalas';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // limite do plano Hobby da Vercel

const DIAS_ANTES = 2;
const OFFSET = '-03:00';

// GET /api/cron/lembretes-escala — Vercel Cron (vercel.json), uma vez por dia:
// avisa quem serve nos cultos de daqui a 2 dias (confirmados e ainda pendentes)
export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const dia = somarDias(dataLocal(new Date()), DIAS_ANTES);
    const escalas = await prisma.escala.findMany({
      where: {
        status: { in: ['CONFIRMADO', 'PENDENTE'] },
        culto: { inicio: { gte: new Date(`${dia}T00:00:00${OFFSET}`), lte: new Date(`${dia}T23:59:59${OFFSET}`) } },
      },
      select: {
        userId: true,
        status: true,
        culto: { select: { inicio: true } },
        funcao: { select: { nome: true } },
        ministerio: { select: { nome: true } },
      },
    });

    // Um por vez: os e-mails já saem em fila por causa do limite do Resend
    for (const e of escalas) {
      const vaga = `${e.ministerio.nome.trim()} · ${e.funcao.nome}`;
      const detalhes = detalhesEscala(e.ministerio.nome, e.funcao.nome, e.culto.inicio);
      await notificar(
        [e.userId],
        e.status === 'CONFIRMADO'
          ? {
              title: `Sua escala é em ${DIAS_ANTES} dias`,
              body: `${vaga} — ${rotuloCulto(e.culto.inicio)}`,
              url: '/minhas-escalas',
              assunto: `Lembrete: você serve ${rotuloCulto(e.culto.inicio)} — ${vaga}`,
              texto: `Faltam ${DIAS_ANTES} dias para você servir:`,
              detalhes,
              complemento: 'Se surgir algum imprevisto, avise a liderança recusando a escala o quanto antes.',
              acao: 'Ver minhas escalas',
            }
          : {
              title: 'Confirme sua escala',
              body: `Faltam ${DIAS_ANTES} dias: ${vaga} — ${rotuloDia(e.culto.inicio)}`,
              url: '/minhas-escalas',
              assunto: `Confirme sua escala: ${vaga} — ${rotuloDia(e.culto.inicio)}`,
              texto: `Faltam ${DIAS_ANTES} dias e sua escala ainda está aguardando sua resposta:`,
              detalhes,
              complemento: 'Confirme se você pode servir ou recuse para a liderança encontrar outra pessoa.',
              acao: 'Confirmar ou recusar',
            }
      );
    }

    const confirmados = escalas.filter((e) => e.status === 'CONFIRMADO').length;
    return NextResponse.json({ dia, confirmados, pendentes: escalas.length - confirmados });
  } catch (error) {
    console.error('Erro no lembrete automático de escala:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
