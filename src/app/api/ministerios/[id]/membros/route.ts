import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

const pessoa = { select: { id: true, name: true, email: true, profileImageUrl: true } } as const;
const adicionarSchema = z.object({ userId: z.string().min(1, 'Pessoa não informada') });

// GET /api/ministerios/[id]/membros — liderança e membros do ministério (líder, co-líder ou admin)
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const { user } = await checkAuth();
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  const { lideraIds } = await permissoesEscala(user);
  if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

  const ministerio = await prisma.ministerio.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      nome: true,
      lider: pessoa,
      coLider: pessoa,
      membros: { select: { user: pessoa }, orderBy: { user: { name: 'asc' } } },
    },
  });
  if (!ministerio) return NextResponse.json({ error: 'Ministério não encontrado' }, { status: 404 });

  return NextResponse.json({
    ministerio: { id: ministerio.id, nome: ministerio.nome.trim() },
    lider: ministerio.lider,
    coLider: ministerio.coLider,
    membros: ministerio.membros.map((m) => m.user),
  });
}

// POST /api/ministerios/[id]/membros — vincula uma pessoa aprovada como membro
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { lideraIds } = await permissoesEscala(user);
    if (!lideraIds.has(params.id)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const { userId } = adicionarSchema.parse(await request.json());
    const [ministerio, pessoaAlvo] = await Promise.all([
      prisma.ministerio.findUnique({ where: { id: params.id }, select: { liderId: true, coLiderId: true } }),
      prisma.users.findUnique({ where: { id: userId }, select: { id: true, approved: true } }),
    ]);
    if (!ministerio) return NextResponse.json({ error: 'Ministério não encontrado' }, { status: 404 });
    if (!pessoaAlvo || !pessoaAlvo.approved) return NextResponse.json({ error: 'Pessoa não encontrada' }, { status: 404 });
    if (userId === ministerio.liderId || userId === ministerio.coLiderId) {
      return NextResponse.json({ error: 'Essa pessoa já faz parte da liderança do ministério' }, { status: 400 });
    }

    // Já vinculada: mantém como está
    await prisma.userMinisterio.upsert({
      where: { userId_ministerioId: { userId, ministerioId: params.id } },
      create: { userId, ministerioId: params.id },
      update: {},
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.errors[0]?.message }, { status: 400 });
    console.error('Erro ao vincular membro ao ministério:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
