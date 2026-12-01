import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { notificar } from '@/lib/notificar';
import { detalhesEscala, rotuloDia } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

const respostaSchema = z.object({ status: z.enum(['CONFIRMADO', 'RECUSADO', 'PENDENTE']) });

// PATCH /api/minhas-escalas/[id] — confirmar, recusar ou mudar a resposta
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { status } = respostaSchema.parse(await request.json());

    const escala = await prisma.escala.findFirst({
      where: { id: params.id, userId: user.id },
      select: {
        id: true,
        status: true,
        culto: { select: { inicio: true } },
        funcao: { select: { nome: true } },
        ministerio: { select: { nome: true, liderId: true, coLiderId: true } },
      },
    });
    if (!escala) return NextResponse.json({ error: 'Escala não encontrada' }, { status: 404 });
    if (escala.culto.inicio.getTime() < Date.now()) {
      return NextResponse.json({ error: 'Este culto já passou' }, { status: 400 });
    }

    await prisma.escala.update({
      where: { id: escala.id },
      data: { status, respondidoEm: status === 'PENDENTE' ? null : new Date() },
    });

    // Recusou: avisa a liderança do ministério (a vaga continua com o nome, como "Recusou")
    if (status === 'RECUSADO' && escala.status !== 'RECUSADO') {
      const lideres = [escala.ministerio.liderId, escala.ministerio.coLiderId].filter((id): id is string => !!id);
      const vaga = `${escala.ministerio.nome.trim()} · ${escala.funcao.nome}`;
      await notificar(lideres, {
        title: 'Escala recusada',
        body: `${user.name} não pode servir em ${vaga} — ${rotuloDia(escala.culto.inicio)}`,
        url: '/escalas',
        assunto: `${user.name} recusou a escala: ${vaga} — ${rotuloDia(escala.culto.inicio)}`,
        texto: `${user.name} recusou a escala e não pode servir:`,
        detalhes: [['Pessoa', user.name], ...detalhesEscala(escala.ministerio.nome, escala.funcao.nome, escala.culto.inicio)],
        complemento: 'A vaga precisa de outra pessoa.',
        acao: 'Abrir escalas',
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
    console.error('Erro ao responder escala:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
