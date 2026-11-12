import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';
import { calcularTroca } from '@/lib/checklist';

export const dynamic = 'force-dynamic';

const atualizarSchema = z.union([
  z.object({ nome: z.string().trim().min(1, 'Nome é obrigatório').max(60) }),
  z.object({ mover: z.enum(['cima', 'baixo']) }),
]);

async function autorizar(ministerioId: string, funcaoId: string) {
  const { user } = await checkAuth();
  if (!user) return null;
  const { lideraIds } = await permissoesEscala(user);
  if (!lideraIds.has(ministerioId)) return null;
  const funcao = await prisma.funcaoMinisterio.findFirst({ where: { id: funcaoId, ministerioId, ativo: true } });
  return funcao;
}

// PATCH /api/ministerios/[id]/funcoes/[funcaoId] — renomeia ou move
export async function PATCH(request: NextRequest, { params }: { params: { id: string; funcaoId: string } }) {
  try {
    const funcao = await autorizar(params.id, params.funcaoId);
    if (!funcao) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const body = atualizarSchema.parse(await request.json());
    if ('nome' in body) {
      await prisma.funcaoMinisterio.update({ where: { id: funcao.id }, data: { nome: body.nome } });
    } else {
      const funcoes = await prisma.funcaoMinisterio.findMany({
        where: { ministerioId: params.id, ativo: true },
        orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      const novaOrdem = calcularTroca(funcoes, funcao.id, body.mover);
      if (novaOrdem) {
        await prisma.$transaction(
          novaOrdem.map(({ id, ordem }) => prisma.funcaoMinisterio.update({ where: { id }, data: { ordem } }))
        );
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.errors[0]?.message }, { status: 400 });
    console.error('Erro ao atualizar função:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}

// DELETE — desativa (preserva o histórico de escalas); sem escalas, apaga
export async function DELETE(_request: NextRequest, { params }: { params: { id: string; funcaoId: string } }) {
  try {
    const funcao = await autorizar(params.id, params.funcaoId);
    if (!funcao) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const usada = await prisma.escala.count({ where: { funcaoId: funcao.id } });
    if (usada) {
      await prisma.funcaoMinisterio.update({ where: { id: funcao.id }, data: { ativo: false } });
      // Vagas futuras dessa função deixam de existir
      await prisma.escala.deleteMany({ where: { funcaoId: funcao.id, culto: { inicio: { gt: new Date() } } } });
    } else {
      await prisma.funcaoMinisterio.delete({ where: { id: funcao.id } });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Erro ao remover função:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
