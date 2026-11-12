import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/app/actions';
import { permissoesEscala } from '@/lib/escalas';

export const dynamic = 'force-dynamic';

// GET /api/escalas/cultos/[cultoId] — vagas de todos os ministérios, atribuições, conflitos e resumo
export async function GET(_request: NextRequest, { params }: { params: { cultoId: string } }) {
  try {
    const { user } = await checkAuth();
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { isAdmin, lideraIds } = await permissoesEscala(user);
    if (!isAdmin && lideraIds.size === 0) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });

    const culto = await prisma.culto.findUnique({ where: { id: params.cultoId }, select: { id: true, nome: true, inicio: true } });
    if (!culto) return NextResponse.json({ error: 'Culto não encontrado' }, { status: 404 });

    const [ministerios, escalas] = await Promise.all([
      // Ministérios com funções ativas (todos servem em todo culto, no MVP)
      prisma.ministerio.findMany({
        where: { funcoes: { some: { ativo: true } } },
        select: {
          id: true,
          nome: true,
          icone: true,
          cor: true,
          funcoes: { where: { ativo: true }, orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }], select: { id: true, nome: true } },
        },
      }),
      prisma.escala.findMany({
        where: { cultoId: culto.id },
        select: {
          id: true,
          status: true,
          funcaoId: true,
          ministerioId: true,
          userId: true,
          user: { select: { id: true, name: true, profileImageUrl: true } },
          funcao: { select: { nome: true } },
          ministerio: { select: { nome: true } },
        },
      }),
    ]);

    const porFuncao = new Map(escalas.map((e) => [e.funcaoId, e]));
    // Conflito: a mesma pessoa em outra vaga do culto (recusadas não contam)
    const conflitosDe = (e: (typeof escalas)[number]) =>
      escalas
        .filter((o) => o.userId === e.userId && o.id !== e.id && o.status !== 'RECUSADO')
        .map((o) => ({ ministerio: o.ministerio.nome.trim(), funcao: o.funcao.nome }));

    const resumo = { vagas: 0, preenchidas: 0, confirmados: 0, aguardando: 0, conflitos: 0 };
    let pendentesLembrete = 0;

    const lista = ministerios
      .map((m) => {
        const editavel = lideraIds.has(m.id);
        const funcoes = m.funcoes.map((f) => {
          const e = porFuncao.get(f.id);
          const conflitos = e && e.status !== 'RECUSADO' ? conflitosDe(e) : [];
          if (editavel) {
            // Resumo: só os ministérios que a pessoa lidera (admin: todos)
            resumo.vagas += 1;
            if (e && e.status !== 'RECUSADO') resumo.preenchidas += 1;
            if (e?.status === 'CONFIRMADO') resumo.confirmados += 1;
            if (e?.status === 'PENDENTE') {
              resumo.aguardando += 1;
              pendentesLembrete += 1;
            }
            if (conflitos.length) resumo.conflitos += 1;
          }
          return {
            id: f.id,
            nome: f.nome,
            escala: e ? { id: e.id, status: e.status, user: e.user, conflitos } : null,
          };
        });
        return { id: m.id, nome: m.nome.trim(), icone: m.icone, cor: m.cor, editavel, funcoes };
      })
      // Os que a pessoa lidera primeiro; depois por nome
      .sort((a, b) => Number(b.editavel) - Number(a.editavel) || a.nome.localeCompare(b.nome, 'pt-BR'));

    return NextResponse.json({ culto, ministerios: lista, resumo, pendentesLembrete });
  } catch (error) {
    console.error('Erro ao carregar escala do culto:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
