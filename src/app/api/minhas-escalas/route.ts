import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { dataLocal, garantirCultos, somarDias } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// GET /api/minhas-escalas — próximas escalas (todos os ministérios), datas de culto das próximas 8 semanas e indisponibilidades
export async function GET() {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

    const hoje = dataLocal(new Date());
    const fim = somarDias(hoje, 56);
    await garantirCultos(hoje, fim);
    const agora = new Date();

    const [escalas, cultos, indisponiveis] = await Promise.all([
      prisma.escala.findMany({
        where: { userId: user.id, culto: { inicio: { gte: agora } } },
        orderBy: { culto: { inicio: 'asc' } },
        select: {
          id: true,
          status: true,
          cultoId: true,
          culto: { select: { id: true, nome: true, inicio: true } },
          funcao: { select: { nome: true } },
          ministerio: { select: { nome: true } },
        },
      }),
      prisma.culto.findMany({
        where: { inicio: { gte: agora, lte: new Date(`${fim}T23:59:59-03:00`) } },
        orderBy: { inicio: 'asc' },
        select: { inicio: true },
      }),
      prisma.indisponibilidade.findMany({ where: { userId: user.id, data: { gte: hoje } }, select: { data: true } }),
    ]);

    const datasIndisponiveis = new Set(indisponiveis.map((i) => i.data));
    const lista = escalas.map((e) => {
      const outras = escalas.filter((o) => o.cultoId === e.cultoId && o.id !== e.id && o.status !== 'RECUSADO');
      return {
        id: e.id,
        status: e.status,
        culto: e.culto,
        funcao: e.funcao.nome,
        ministerio: e.ministerio.nome.trim(),
        indisponivel: datasIndisponiveis.has(dataLocal(e.culto.inicio)),
        tambemEm: outras.map((o) => `${o.ministerio.nome.trim()} · ${o.funcao.nome}`),
      };
    });

    // Datas de culto (uma por dia) para marcar indisponibilidade
    const datas = Array.from(new Set(cultos.map((c) => dataLocal(c.inicio))));

    return NextResponse.json({
      escalas: lista,
      pendentes: lista.filter((e) => e.status === 'PENDENTE').length,
      ministerios: user.ministeriosNav.map((m) => m.nome),
      datas,
      indisponiveis: Array.from(datasIndisponiveis),
    });
  } catch (error) {
    console.error('Erro ao carregar minhas escalas:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
