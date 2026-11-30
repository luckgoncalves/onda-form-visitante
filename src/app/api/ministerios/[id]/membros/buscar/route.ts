import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// GET /api/ministerios/[id]/membros/buscar?q= — pessoas aprovadas que ainda não estão no ministério
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const { user } = await checkAuth();
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  const { lideraIds } = await permissoesEscala(user);
  if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

  const q = (new URL(request.url).searchParams.get('q') || '').trim();
  if (q.length < 2) return NextResponse.json({ pessoas: [] });

  const ministerio = await prisma.ministerio.findUnique({
    where: { id: params.id },
    select: { liderId: true, coLiderId: true, membros: { select: { userId: true } } },
  });
  if (!ministerio) return NextResponse.json({ error: 'Ministério não encontrado' }, { status: 404 });

  const jaNoMinisterio = [ministerio.liderId, ministerio.coLiderId, ...ministerio.membros.map((m) => m.userId)].filter(
    (id): id is string => !!id
  );

  const pessoas = await prisma.users.findMany({
    where: {
      approved: true,
      id: { notIn: jaNoMinisterio },
      OR: [{ name: { contains: q } }, { email: { contains: q } }],
    },
    select: { id: true, name: true, email: true, profileImageUrl: true },
    orderBy: { name: 'asc' },
    take: 20,
  });
  return NextResponse.json({ pessoas });
}
