import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';

export const dynamic = 'force-dynamic';

// GET /api/minhas-escalas/resumo — card da home: escalas aguardando resposta e a próxima escala
export async function GET() {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const agora = new Date();
    const [pendentes, proxima] = await Promise.all([
      prisma.escala.count({ where: { userId: user.id, status: 'PENDENTE', culto: { inicio: { gte: agora } } } }),
      prisma.escala.findFirst({
        where: { userId: user.id, status: { not: 'RECUSADO' }, culto: { inicio: { gte: agora } } },
        orderBy: { culto: { inicio: 'asc' } },
        select: {
          culto: { select: { nome: true, inicio: true } },
          funcao: { select: { nome: true } },
          ministerio: { select: { nome: true } },
        },
      }),
    ]);
    return NextResponse.json({
      pendentes,
      proxima: proxima && {
        culto: proxima.culto,
        funcao: proxima.funcao.nome,
        ministerio: proxima.ministerio.nome.trim(),
      },
    });
  } catch (error) {
    console.error('Erro ao carregar resumo das escalas:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
