import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

const criarSchema = z.object({ nome: z.string().trim().min(1, 'Nome é obrigatório').max(60) });

// GET /api/ministerios/[id]/funcoes — funções (vagas) ativas do ministério (líder ou admin)
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const { user } = await checkAuth();
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  const { lideraIds } = await permissoesEscala(user);
  if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

  const [ministerio, funcoes] = await Promise.all([
    prisma.ministerio.findUnique({ where: { id: params.id }, select: { id: true, nome: true } }),
    prisma.funcaoMinisterio.findMany({
      where: { ministerioId: params.id, ativo: true },
      orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, nome: true, ordem: true },
    }),
  ]);
  if (!ministerio) return NextResponse.json({ error: 'Ministério não encontrado' }, { status: 404 });
  return NextResponse.json({ ministerio: { ...ministerio, nome: ministerio.nome.trim() }, funcoes });
}

// POST /api/ministerios/[id]/funcoes — nova função no fim da lista
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { lideraIds } = await permissoesEscala(user);
    if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const { nome } = criarSchema.parse(await request.json());
    const ultima = await prisma.funcaoMinisterio.findFirst({
      where: { ministerioId: params.id },
      orderBy: { ordem: 'desc' },
      select: { ordem: true },
    });
    const funcao = await prisma.funcaoMinisterio.create({
      data: { ministerioId: params.id, nome, ordem: (ultima?.ordem ?? -1) + 1 },
      select: { id: true, nome: true, ordem: true },
    });
    return NextResponse.json(funcao, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.errors[0]?.message }, { status: 400 });
    console.error('Erro ao criar função:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
