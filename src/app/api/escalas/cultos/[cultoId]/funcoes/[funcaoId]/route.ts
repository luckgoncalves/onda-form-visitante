import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { notificar } from '@/lib/notificar';
import { dataLocal, detalhesEscala, membrosDoMinisterio, permissoesEscala, rotuloCulto, rotuloDia } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

const escalarSchema = z.object({
  userId: z.string().min(1),
  /** Quem a tela mostrava na vaga (null = vazia); diferente do banco = outra pessoa mexeu antes */
  atualId: z.string().nullable(),
});
const removerSchema = z.object({ atualId: z.string().nullable() });

async function carregar(cultoId: string, funcaoId: string) {
  const { user } = await checkAuth();
  if (!user) return { erro: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) };
  const [culto, funcao] = await Promise.all([
    prisma.culto.findUnique({ where: { id: cultoId }, select: { id: true, inicio: true } }),
    prisma.funcaoMinisterio.findFirst({
      where: { id: funcaoId, ativo: true },
      select: { id: true, nome: true, ministerioId: true, ministerio: { select: { nome: true } } },
    }),
  ]);
  if (!culto || !funcao) return { erro: NextResponse.json({ error: 'Vaga não encontrada' }, { status: 404 }) };
  const { lideraIds } = await permissoesEscala(user);
  if (!lideraIds.has(funcao.ministerioId)) return { erro: NextResponse.json({ error: 'Não autorizado' }, { status: 403 }) };
  if (culto.inicio.getTime() < Date.now() - 3 * 60 * 60 * 1000) {
    return { erro: NextResponse.json({ error: 'Este culto já passou' }, { status: 400 }) };
  }
  const atual = await prisma.escala.findUnique({
    where: { cultoId_funcaoId: { cultoId, funcaoId } },
    select: { id: true, userId: true },
  });
  return { user, culto, funcao, atual };
}

const slotTaken = () => NextResponse.json({ error: 'slot_taken' }, { status: 409 });

// PUT — escalar (ou trocar) a pessoa da vaga; nasce como "pendente"
export async function PUT(request: NextRequest, { params }: { params: { cultoId: string; funcaoId: string } }) {
  try {
    const ctx = await carregar(params.cultoId, params.funcaoId);
    if ('erro' in ctx) return ctx.erro;
    const { user, culto, funcao, atual } = ctx;
    const { userId, atualId } = escalarSchema.parse(await request.json());

    if ((atual?.userId ?? null) !== atualId) return slotTaken();
    if (atual?.userId === userId) return NextResponse.json({ ok: true });

    // Só membros do ministério; validado no servidor
    const membros = await membrosDoMinisterio(funcao.ministerioId);
    if (!membros.some((m) => m.id === userId)) return NextResponse.json({ error: 'not_member' }, { status: 400 });

    const indisponivel = await prisma.indisponibilidade.findUnique({
      where: { userId_data: { userId, data: dataLocal(culto.inicio) } },
    });
    if (indisponivel) return NextResponse.json({ error: 'member_unavailable' }, { status: 409 });

    try {
      await prisma.$transaction(async (tx) => {
        if (atual) {
          // Remove só se ainda é a mesma pessoa (outra gravação pode ter mexido)
          const { count } = await tx.escala.deleteMany({ where: { id: atual.id, userId: atual.userId } });
          if (count === 0) throw new Prisma.PrismaClientKnownRequestError('slot_taken', { code: 'P2002', clientVersion: '' });
        }
        await tx.escala.create({
          data: { cultoId: culto.id, funcaoId: funcao.id, ministerioId: funcao.ministerioId, userId, atribuidoPorId: user.id },
        });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return slotTaken();
      throw e;
    }

    const vaga = `${funcao.ministerio.nome.trim()} · ${funcao.nome}`;
    const detalhes = detalhesEscala(funcao.ministerio.nome, funcao.nome, culto.inicio);
    await Promise.all([
      notificar([userId], {
        title: 'Você foi escalado',
        body: `Você foi escalado: ${vaga} — ${rotuloCulto(culto.inicio)}`,
        url: '/minhas-escalas',
        assunto: `Você foi escalado: ${vaga} — ${rotuloDia(culto.inicio)}`,
        texto: 'Você foi escalado para servir:',
        detalhes,
        complemento: 'Confirme se você pode servir. Se não puder, recuse para a liderança encontrar outra pessoa.',
        acao: 'Confirmar ou recusar',
      }),
      atual &&
        notificar([atual.userId], {
          title: 'Escala atualizada',
          body: `Você foi removido da escala de ${vaga} — ${rotuloDia(culto.inicio)}`,
          url: '/minhas-escalas',
          assunto: `Você saiu da escala: ${vaga} — ${rotuloDia(culto.inicio)}`,
          texto: 'Você foi removido desta escala:',
          detalhes,
          complemento: 'Não precisa fazer nada.',
          acao: 'Ver minhas escalas',
        }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
    console.error('Erro ao escalar:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}

// DELETE — libera a vaga
export async function DELETE(request: NextRequest, { params }: { params: { cultoId: string; funcaoId: string } }) {
  try {
    const ctx = await carregar(params.cultoId, params.funcaoId);
    if ('erro' in ctx) return ctx.erro;
    const { culto, funcao, atual } = ctx;
    const { atualId } = removerSchema.parse(await request.json());

    if (!atual || atual.userId !== atualId) return slotTaken();
    const { count } = await prisma.escala.deleteMany({ where: { id: atual.id, userId: atual.userId } });
    if (count === 0) return slotTaken();

    const vaga = `${funcao.ministerio.nome.trim()} · ${funcao.nome}`;
    await notificar([atual.userId], {
      title: 'Escala atualizada',
      body: `Você foi removido da escala de ${vaga} — ${rotuloDia(culto.inicio)}`,
      url: '/minhas-escalas',
      assunto: `Você saiu da escala: ${vaga} — ${rotuloDia(culto.inicio)}`,
      texto: 'Você foi removido desta escala:',
      detalhes: detalhesEscala(funcao.ministerio.nome, funcao.nome, culto.inicio),
      complemento: 'Não precisa fazer nada.',
      acao: 'Ver minhas escalas',
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
    console.error('Erro ao remover da escala:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
