import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { sendPushToUser } from '@/lib/push';
import { permissoesEscala, rotuloDia } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// POST /api/escalas/cultos/[cultoId]/lembretes — lembra quem está "aguardando" nos ministérios que a pessoa lidera
export async function POST(_request: NextRequest, { params }: { params: { cultoId: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { lideraIds } = await permissoesEscala(user);

    const pendentes = await prisma.escala.findMany({
      where: { cultoId: params.cultoId, status: 'PENDENTE', ministerioId: { in: Array.from(lideraIds) } },
      select: {
        userId: true,
        culto: { select: { inicio: true } },
        funcao: { select: { nome: true } },
        ministerio: { select: { nome: true } },
      },
    });

    await Promise.allSettled(
      pendentes.map((p) =>
        sendPushToUser(p.userId, {
          title: 'Confirme sua escala',
          body: `Confirme sua escala de ${p.ministerio.nome.trim()} · ${p.funcao.nome} — ${rotuloDia(p.culto.inicio)}`,
          url: '/minhas-escalas',
        })
      )
    );
    return NextResponse.json({ enviados: pendentes.length });
  } catch (error) {
    console.error('Erro ao enviar lembretes:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
