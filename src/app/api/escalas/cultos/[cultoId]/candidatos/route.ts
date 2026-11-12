import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { dataLocal, janelaDoMes, membrosDoMinisterio, mesDe, permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

type Situacao = 'disponivel' | 'conflito' | 'nesta_vaga' | 'indisponivel';
const ORDEM: Record<Situacao, number> = { disponivel: 1, conflito: 2, nesta_vaga: 3, indisponivel: 4 };

// GET /api/escalas/cultos/[cultoId]/candidatos?funcaoId= — membros do ministério da vaga, com situação e carga do mês
export async function GET(request: NextRequest, { params }: { params: { cultoId: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

    const funcaoId = new URL(request.url).searchParams.get('funcaoId') || '';
    const [culto, funcao] = await Promise.all([
      prisma.culto.findUnique({ where: { id: params.cultoId }, select: { id: true, inicio: true } }),
      prisma.funcaoMinisterio.findFirst({
        where: { id: funcaoId, ativo: true },
        select: { id: true, ministerioId: true, nome: true, ministerio: { select: { nome: true } } },
      }),
    ]);
    if (!culto || !funcao) return NextResponse.json({ error: 'Vaga não encontrada' }, { status: 404 });

    const { lideraIds } = await permissoesEscala(user);
    if (!lideraIds.has(funcao.ministerioId)) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const membros = await membrosDoMinisterio(funcao.ministerioId);
    const ids = membros.map((m) => m.id);
    const dia = dataLocal(culto.inicio);

    const [escalasNoCulto, escalasNoMes, indisponiveis, outrosVinculos] = await Promise.all([
      prisma.escala.findMany({
        where: { cultoId: culto.id, userId: { in: ids } },
        select: { userId: true, funcaoId: true, status: true, funcao: { select: { nome: true } }, ministerio: { select: { nome: true } } },
      }),
      // Carga do mês: todos os ministérios, sem as recusadas
      prisma.escala.groupBy({
        by: ['userId'],
        where: { userId: { in: ids }, status: { not: 'RECUSADO' }, culto: { inicio: janelaDoMes(mesDe(culto.inicio)) } },
        _count: { _all: true },
      }),
      prisma.indisponibilidade.findMany({ where: { userId: { in: ids }, data: dia }, select: { userId: true } }),
      // Outros ministérios de cada membro ("· também em Kids")
      prisma.ministerio.findMany({
        where: {
          id: { not: funcao.ministerioId },
          OR: [{ liderId: { in: ids } }, { coLiderId: { in: ids } }, { membros: { some: { userId: { in: ids } } } }],
        },
        select: { nome: true, liderId: true, coLiderId: true, membros: { select: { userId: true } } },
      }),
    ]);

    const indisponivel = new Set(indisponiveis.map((i) => i.userId));
    const carga = new Map(escalasNoMes.map((g) => [g.userId, g._count._all]));

    const candidatos = membros
      .map((m) => {
        const minhas = escalasNoCulto.filter((e) => e.userId === m.id);
        const nestaVaga = minhas.some((e) => e.funcaoId === funcao.id);
        const outra = minhas.find((e) => e.funcaoId !== funcao.id && e.status !== 'RECUSADO');
        const situacao: Situacao = indisponivel.has(m.id)
          ? 'indisponivel'
          : nestaVaga
            ? 'nesta_vaga'
            : outra
              ? 'conflito'
              : 'disponivel';
        const outrosMinisterios = outrosVinculos
          .filter((o) => o.liderId === m.id || o.coLiderId === m.id || o.membros.some((x) => x.userId === m.id))
          .map((o) => o.nome.trim());
        return {
          id: m.id,
          name: m.name,
          profileImageUrl: m.profileImageUrl,
          situacao,
          conflito: outra ? `${outra.ministerio.nome.trim()} · ${outra.funcao.nome}` : null,
          outrosMinisterios,
          noMes: carga.get(m.id) ?? 0,
        };
      })
      // Por situação; dentro dela, quem tem menos escalas no mês e depois o nome
      .sort(
        (a, b) =>
          ORDEM[a.situacao] - ORDEM[b.situacao] || a.noMes - b.noMes || a.name.localeCompare(b.name, 'pt-BR')
      );

    return NextResponse.json({ ministerio: funcao.ministerio.nome.trim(), funcao: funcao.nome, candidatos });
  } catch (error) {
    console.error('Erro ao listar candidatos:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
