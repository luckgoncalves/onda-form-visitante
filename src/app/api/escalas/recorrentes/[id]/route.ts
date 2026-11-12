import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';

export const dynamic = 'force-dynamic';

// DELETE /api/escalas/recorrentes/[id] — desativa o culto fixo e apaga os cultos futuros dele que ainda não têm escala
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { user } = await checkAuth();
    if (user?.role !== 'admin') return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    await prisma.$transaction([
      prisma.cultoRecorrente.update({ where: { id: params.id }, data: { ativo: false } }),
      prisma.culto.deleteMany({
        where: { recorrenteId: params.id, inicio: { gt: new Date() }, escalas: { none: {} } },
      }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Erro ao remover culto recorrente:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
