import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';

export const dynamic = 'force-dynamic';

const recorrenteSchema = z.object({
  nome: z.string().trim().min(1, 'Nome é obrigatório').max(60),
  diaSemana: z.number().int().min(0).max(6),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida'),
});

// GET /api/escalas/recorrentes — cultos fixos da semana (admin)
export async function GET() {
  const { user } = await checkAuth();
  if (user?.role !== 'admin') return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
  const recorrentes = await prisma.cultoRecorrente.findMany({
    where: { ativo: true },
    orderBy: [{ diaSemana: 'asc' }, { hora: 'asc' }],
  });
  return NextResponse.json({ recorrentes });
}

// POST /api/escalas/recorrentes
export async function POST(request: NextRequest) {
  try {
    const { user } = await checkAuth();
    if (user?.role !== 'admin') return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    const dados = recorrenteSchema.parse(await request.json());
    const recorrente = await prisma.cultoRecorrente.create({ data: dados });
    return NextResponse.json(recorrente, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.errors[0]?.message }, { status: 400 });
    console.error('Erro ao criar culto recorrente:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
