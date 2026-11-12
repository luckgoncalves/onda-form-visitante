import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { dataLocal, garantirCultos, permissoesEscala, somarDias } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// GET /api/escalas/cultos — próximos cultos (8 semanas a partir de hoje) para a faixa de cultos do líder
export async function GET() {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { isAdmin, lideraIds } = await permissoesEscala(user);
    if (!isAdmin && lideraIds.size === 0) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const hoje = dataLocal(new Date());
    const fim = somarDias(hoje, 56);
    await garantirCultos(hoje, fim);

    // Só cultos a partir de agora (o que começou há até 3h ainda conta)
    const cultos = await prisma.culto.findMany({
      where: { inicio: { gte: new Date(Date.now() - 3 * 60 * 60 * 1000), lte: new Date(`${fim}T23:59:59-03:00`) } },
      orderBy: { inicio: 'asc' },
      select: { id: true, nome: true, inicio: true },
    });

    // Ao abrir, o selecionado é o primeiro da lista (o próximo culto)
    const proximo = cultos[0];
    // Ministérios que a pessoa lidera (admin: todos), inclusive sem funções cadastradas
    const liderados = await prisma.ministerio.findMany({
      where: isAdmin ? {} : { id: { in: Array.from(lideraIds) } },
      select: { id: true, nome: true },
    });
    return NextResponse.json({
      cultos,
      proximoId: proximo?.id ?? null,
      liderados: liderados
        .map((m) => ({ id: m.id, nome: m.nome.trim() }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      isAdmin,
    });
  } catch (error) {
    console.error('Erro ao listar cultos:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
