import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// DELETE /api/ministerios/[id]/membros/[userId] — desvincula o membro (líder, co-líder ou admin)
export async function DELETE(_request: NextRequest, { params }: { params: { id: string; userId: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { lideraIds } = await permissoesEscala(user);
    if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    await prisma.userMinisterio.deleteMany({ where: { ministerioId: params.id, userId: params.userId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Erro ao remover membro do ministério:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
