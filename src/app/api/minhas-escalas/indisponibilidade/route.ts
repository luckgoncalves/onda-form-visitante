import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';

export const dynamic = 'force-dynamic';

const dataSchema = z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

// PUT /api/minhas-escalas/indisponibilidade — marca um dia indisponível (vale para todos os ministérios)
export async function PUT(request: NextRequest) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { data } = dataSchema.parse(await request.json());
    await prisma.indisponibilidade.createMany({ data: [{ userId: user.id, data }], skipDuplicates: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Data inválida' }, { status: 400 });
    console.error('Erro ao marcar indisponibilidade:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}

// DELETE /api/minhas-escalas/indisponibilidade?data=aaaa-mm-dd
export async function DELETE(request: NextRequest) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { data } = dataSchema.parse({ data: new URL(request.url).searchParams.get('data') });
    await prisma.indisponibilidade.deleteMany({ where: { userId: user.id, data } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Data inválida' }, { status: 400 });
    console.error('Erro ao desmarcar indisponibilidade:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
