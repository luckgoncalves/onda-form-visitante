'use client';

import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Bell, ChevronRight, Plus, Settings2, UserCog } from 'lucide-react';
import { checkAuth } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AvatarEscala, dataCulto, nomeDoMes, periodo, rotuloCultoCompleto, STATUS_ESCALA, StatusComPonto, StatusEscala,
} from '@/components/escalas/escala-ui';
import { Candidato, PainelEscalar, VagaSelecionada } from '@/components/escalas/painel-escalar';

type Culto = { id: string; nome: string; inicio: string };
type Pessoa = { id: string; name: string; profileImageUrl: string | null };
type Funcao = {
  id: string;
  nome: string;
  escala: { id: string; status: StatusEscala; user: Pessoa; conflitos: { ministerio: string; funcao: string }[] } | null;
};
type Ministerio = { id: string; nome: string; editavel: boolean; funcoes: Funcao[] };
type Escala = {
  culto: Culto;
  ministerios: Ministerio[];
  resumo: { vagas: number; preenchidas: number; confirmados: number; aguardando: number; conflitos: number };
  pendentesLembrete: number;
};

/** "Outubro 2026" no fuso de São Paulo */
function mesDoCulto(inicio: string) {
  return nomeDoMes(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date(inicio)));
}

function useIsDesktop() {
  const [v, setV] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const u = () => setV(m.matches);
    u();
    m.addEventListener('change', u);
    return () => m.removeEventListener('change', u);
  }, []);
  return v;
}

const preenchidas = (m: Ministerio) => m.funcoes.filter((f) => f.escala && f.escala.status !== 'RECUSADO').length;

export default function EscalasPage() {
  return (
    <Suspense>
      <MontarEscala />
    </Suspense>
  );
}

function MontarEscala() {
  const router = useRouter();
  const ministerioParam = useSearchParams().get('ministerio');
  const { toast } = useToast();
  const isDesktop = useIsDesktop();

  const [cultos, setCultos] = useState<Culto[] | null>(null);
  const [liderados, setLiderados] = useState<{ id: string; nome: string }[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cultoId, setCultoId] = useState<string | null>(null);
  const [escala, setEscala] = useState<Escala | null>(null);
  const [erro, setErro] = useState(false);
  const [visao, setVisao] = useState<'ministerio' | 'culto'>('ministerio');
  const [ministerioId, setMinisterioId] = useState<string | null>(null);
  const [vaga, setVaga] = useState<VagaSelecionada | null>(null);
  const [lembrando, setLembrando] = useState(false);
  const origemRef = useRef<HTMLElement | null>(null);
  const ministerioUrlRef = useRef<string | null>(null);

  // Próximos cultos (8 semanas); o selecionado ao abrir é o próximo
  const carregarCultos = useCallback(
    async () => {
      setCultos(null);
      try {
        const res = await fetch('/api/escalas/cultos');
        if (res.status === 403) {
          router.replace('/minhas-escalas');
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json();
        setCultos(data.cultos);
        setLiderados(data.liderados);
        setIsAdmin(data.isAdmin);
        setCultoId(data.proximoId);
        setMinisterioId((atual) => atual ?? ministerioUrlRef.current ?? data.liderados[0]?.id ?? null);
      } catch {
        setErro(true);
      }
    },
    [router]
  );

  const carregarEscala = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/escalas/cultos/${id}`);
      if (!res.ok) throw new Error();
      setEscala(await res.json());
    } catch {
      toast({ title: 'Não foi possível carregar a escala.', variant: 'destructive' });
    }
  }, [toast]);

  // Vindo do menu lateral de outro ministério com a página aberta
  useEffect(() => {
    ministerioUrlRef.current = ministerioParam;
    if (ministerioParam) setMinisterioId(ministerioParam);
  }, [ministerioParam]);

  useEffect(() => {
    checkAuth().then(({ user }) => {
      if (!user) {
        router.push('/');
        return;
      }
      carregarCultos();
    });
  }, [router, carregarCultos]);

  useEffect(() => {
    setEscala(null);
    if (cultoId) carregarEscala(cultoId);
  }, [cultoId, carregarEscala]);

  const ministeriosEscala = escala?.ministerios ?? [];
  const ministerioAtual = ministeriosEscala.find((m) => m.id === ministerioId) ?? null;
  const nomeMinisterioAtual = liderados.find((m) => m.id === ministerioId)?.nome ?? '';
  const subtitulo = `${liderados.length === 1 ? liderados[0].nome : 'Coordenação'} · Próximos cultos`;

  const abrirVaga = (m: Ministerio, f: Funcao, origem: HTMLElement) => {
    if (!m.editavel || !escala) return;
    origemRef.current = origem;
    setMinisterioId(m.id);
    setVaga({
      cultoId: escala.culto.id,
      funcaoId: f.id,
      ministerio: m.nome,
      funcao: f.nome,
      subtitulo: rotuloCultoCompleto(escala.culto.inicio, escala.culto.nome),
      atual: f.escala ? { id: f.escala.user.id, name: f.escala.user.name } : null,
    });
  };

  const tratarErro = async (res: Response) => {
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data.error === 'slot_taken') {
      toast({ title: 'Essa vaga acabou de ser preenchida por outra pessoa' });
    } else if (res.status === 409 && data.error === 'member_unavailable') {
      toast({ title: 'Essa pessoa marcou a data como indisponível.', variant: 'destructive' });
    } else {
      toast({ title: 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
    }
  };

  /** Aplica na tela na hora; recarrega do servidor (conflitos, resumo) e desfaz se falhar */
  const atualizarVaga = (funcaoId: string, escalaNova: Funcao['escala']) =>
    setEscala((e) =>
      e && {
        ...e,
        ministerios: e.ministerios.map((m) => ({
          ...m,
          funcoes: m.funcoes.map((f) => (f.id === funcaoId ? { ...f, escala: escalaNova } : f)),
        })),
      }
    );

  const escolher = async (c: Candidato) => {
    if (!vaga || !escala) return;
    const v = vaga;
    setVaga(null);
    atualizarVaga(v.funcaoId, { id: 'temp', status: 'PENDENTE', user: { id: c.id, name: c.name, profileImageUrl: c.profileImageUrl }, conflitos: [] });
    try {
      const res = await fetch(`/api/escalas/cultos/${v.cultoId}/funcoes/${v.funcaoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: c.id, atualId: v.atual?.id ?? null }),
      });
      if (!res.ok) await tratarErro(res);
      else toast({ title: `${c.name} escalado · convite enviado` });
    } catch {
      toast({ title: 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
    }
    carregarEscala(v.cultoId);
  };

  const remover = async () => {
    if (!vaga?.atual) return;
    const v = vaga;
    setVaga(null);
    atualizarVaga(v.funcaoId, null);
    try {
      const res = await fetch(`/api/escalas/cultos/${v.cultoId}/funcoes/${v.funcaoId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ atualId: v.atual!.id }),
      });
      if (!res.ok) await tratarErro(res);
      else toast({ title: 'Vaga liberada' });
    } catch {
      toast({ title: 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
    }
    carregarEscala(v.cultoId);
  };

  const lembrar = async () => {
    if (!escala) return;
    setLembrando(true);
    try {
      const res = await fetch(`/api/escalas/cultos/${escala.culto.id}/lembretes`, { method: 'POST' });
      if (!res.ok) throw new Error();
      const { enviados } = await res.json();
      toast({ title: enviados === 1 ? 'Lembrete enviado para 1 pessoa' : `Lembrete enviado para ${enviados} pessoas` });
    } catch {
      toast({ title: 'Não foi possível enviar os lembretes.', variant: 'destructive' });
    } finally {
      setLembrando(false);
    }
  };

  // ─── Peças ───
  const cardCulto = (c: Culto, vertical: boolean) => {
    const ativo = c.id === cultoId;
    const d = dataCulto(c.inicio);
    return (
      <button
        key={c.id}
        type="button"
        aria-pressed={ativo}
        onClick={() => setCultoId(c.id)}
        className={cn(
          'shrink-0 rounded-2xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2',
          vertical
            ? cn('flex w-full items-center gap-3 px-4 py-3', ativo ? 'border-onda-blue bg-onda-blue text-white' : 'border-[#E3E6EF] bg-white text-[#0E1024] hover:bg-[#F8F9FC]')
            : cn('flex min-h-[84px] w-24 flex-col justify-center px-3 py-2 focus-visible:ring-white', ativo ? 'border-white bg-white text-onda-blue' : 'border-white/[.22] bg-white/10 text-white')
        )}
      >
        {vertical ? (
          <>
            <span className="text-2xl font-bold leading-none">{d.dia}</span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold uppercase">{d.semana}</span>
              <span className="block truncate text-sm">{d.hora} · {c.nome}</span>
            </span>
          </>
        ) : (
          <>
            <span className="text-xs font-semibold uppercase">{d.semana}</span>
            <span className="text-2xl font-bold leading-tight">{d.dia}</span>
            <span className="text-xs">{d.hora} · {periodo(c.inicio)}</span>
          </>
        )}
      </button>
    );
  };

  const resumo = escala && (
    <section aria-label="Resumo do culto" className="rounded-[20px] bg-white p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-base font-bold text-[#0E1024]">
          {escala.resumo.preenchidas} de {escala.resumo.vagas} {escala.resumo.vagas === 1 ? 'vaga preenchida' : 'vagas preenchidas'}
        </p>
        <p className="shrink-0 text-[13px] text-[#5B6478]">{dataCulto(escala.culto.inicio).diaMes}</p>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#E8E9F4]">
        <div
          className="h-full rounded-full bg-onda-blue transition-all"
          style={{ width: `${escala.resumo.vagas ? (escala.resumo.preenchidas / escala.resumo.vagas) * 100 : 0}%` }}
        />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-[#5B6478]">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_ESCALA.CONFIRMADO.cor }} />{escala.resumo.confirmados} confirmados</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_ESCALA.PENDENTE.cor }} />{escala.resumo.aguardando} aguardando</span>
        <span className={cn('inline-flex items-center gap-1', escala.resumo.conflitos > 0 ? 'font-semibold text-[#9A6200]' : 'text-[#5B6478]')}>
          <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
          {escala.resumo.conflitos} {escala.resumo.conflitos === 1 ? 'conflito' : 'conflitos'}
        </span>
      </div>
    </section>
  );

  const vagaPreenchida = (m: Ministerio, f: Funcao) => {
    const e = f.escala!;
    const conflito = e.conflitos[0];
    return (
      <button
        type="button"
        onClick={(ev) => abrirVaga(m, f, ev.currentTarget)}
        className={cn(
          'w-full rounded-[20px] border bg-white px-4 py-3.5 text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-onda-blue/40',
          conflito ? 'border-[#F0C36A]' : 'border-[#E3E6EF]'
        )}
      >
        <span className="block text-xs font-bold uppercase tracking-[0.04em] text-[#5B6478]">{f.nome}</span>
        <span className="mt-2 flex items-center gap-3">
          <AvatarEscala nome={e.user.name} foto={e.user.profileImageUrl} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold text-[#0E1024]">{e.user.name}</span>
            <StatusComPonto status={e.status} />
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[#5B6478]" />
        </span>
        {conflito && (
          <span className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF4DC] px-3 py-2 text-[13px] text-[#7A4B00]">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Também escalado em {e.conflitos.map((c) => `${c.ministerio} · ${c.funcao}`).join(', ')}
          </span>
        )}
      </button>
    );
  };

  const vagaVazia = (m: Ministerio, f: Funcao) => (
    <button
      type="button"
      onClick={(ev) => abrirVaga(m, f, ev.currentTarget)}
      className="w-full rounded-[20px] border-[1.5px] border-dashed border-[#C5C9DE] bg-[#F8F9FC] px-4 py-3.5 text-left hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-onda-blue/40"
    >
      <span className="block text-xs font-bold uppercase tracking-[0.04em] text-[#5B6478]">{f.nome}</span>
      <span className="mt-2 flex items-center gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-dashed border-[#C5C9DE] text-onda-blue">
          <Plus className="h-5 w-5" />
        </span>
        <span className="text-[15px] font-bold text-onda-blue">Escalar membro</span>
      </span>
    </button>
  );

  const porMinisterio = (
    <>
      {/* Chips: só os ministérios que a pessoa lidera (admin: todos) */}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:flex-wrap lg:px-0">
        {liderados.map((l) => {
          const m = ministeriosEscala.find((x) => x.id === l.id);
          const ativo = l.id === ministerioId;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => setMinisterioId(l.id)}
              className={cn(
                'h-10 shrink-0 whitespace-nowrap rounded-[20px] border px-4 text-sm font-semibold transition-colors',
                ativo ? 'border-onda-blue bg-onda-blue text-white' : 'border-[#D6DAF0] bg-white text-onda-blue'
              )}
            >
              {l.nome} {m ? `${preenchidas(m)}/${m.funcoes.length}` : '0/0'}
            </button>
          );
        })}
      </div>

      {ministerioAtual ? (
        <ul className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
          {ministerioAtual.funcoes.map((f) => (
            <li key={f.id}>{f.escala ? vagaPreenchida(ministerioAtual, f) : vagaVazia(ministerioAtual, f)}</li>
          ))}
        </ul>
      ) : ministerioId ? (
        <div className="rounded-[20px] bg-white p-5 text-center">
          <p className="text-[15px] text-[#0E1024]">
            Este ministério ainda não tem funções. Cadastre as funções para montar a escala.
          </p>
          <Link
            href={`/escalas/funcoes?ministerio=${ministerioId}`}
            className="mt-3 inline-flex h-11 items-center rounded-xl border-[1.5px] border-onda-blue px-4 text-[15px] font-semibold text-onda-blue"
          >
            Cadastrar funções
          </Link>
        </div>
      ) : null}

      {ministerioId && ministerioAtual && (
        <Link
          href={`/escalas/funcoes?ministerio=${ministerioId}`}
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-onda-blue"
        >
          <Settings2 aria-hidden="true" className="h-4 w-4" />
          Configurar funções de {nomeMinisterioAtual}
        </Link>
      )}

      {ministerioId && (
        <Link
          href={`/ministerios/${ministerioId}/membros`}
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-onda-blue"
        >
          <UserCog aria-hidden="true" className="h-4 w-4" />
          Membros de {nomeMinisterioAtual}
        </Link>
      )}
    </>
  );

  const cultoInteiro = (
    <div className="grid gap-3 lg:[grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
      {ministeriosEscala.map((m) => {
        const n = preenchidas(m);
        const completo = n === m.funcoes.length;
        return (
          <section key={m.id} aria-label={m.nome} className="rounded-[20px] bg-white p-4">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0E1024]">{m.nome}</h2>
              <span className={cn('rounded-full px-2.5 py-0.5 text-[13px] font-bold', completo ? 'bg-[#E1F4EC] text-[#1E6B52]' : 'bg-[#E8E9F4] text-onda-blue')}>
                {n}/{m.funcoes.length}
              </span>
            </div>
            <ul>
              {m.funcoes.map((f) => {
                const e = f.escala;
                const conflito = !!e?.conflitos.length;
                const conteudo = (
                  <>
                    <span className="w-[110px] shrink-0 truncate text-[13px] text-[#5B6478]">{f.nome}</span>
                    <span className={cn('min-w-0 flex-1 truncate text-sm font-semibold', !e ? 'text-onda-blue' : conflito ? 'text-[#7A4B00]' : 'text-[#0E1024]')}>
                      {e ? `${e.user.name}${conflito ? ' · conflito' : ''}` : 'Vago'}
                    </span>
                    {e ? (
                      <span className="sr-only">{STATUS_ESCALA[e.status].label}</span>
                    ) : null}
                    <span
                      aria-hidden="true"
                      className={cn('h-2.5 w-2.5 shrink-0 rounded-full', !e && 'border-[1.5px] border-dashed border-[#C5C9DE]')}
                      style={e ? { backgroundColor: STATUS_ESCALA[e.status].cor } : undefined}
                    />
                  </>
                );
                const classe = 'flex min-h-11 w-full items-center gap-2 border-b border-[#ECEDF3] text-left last:border-b-0';
                return (
                  <li key={f.id} className="border-b border-[#ECEDF3] last:border-b-0">
                    {m.editavel ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          setVisao('ministerio');
                          abrirVaga(m, f, ev.currentTarget);
                        }}
                        className={cn(classe, 'border-0 hover:bg-[#F8F9FC]')}
                      >
                        {conteudo}
                      </button>
                    ) : (
                      <div className={cn(classe, 'border-0')}>{conteudo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );

  const pendentes = escala?.pendentesLembrete ?? 0;

  return (
    <div className="mt-[72px] min-h-[calc(100dvh-72px)] bg-[#F5F6FA] pb-[150px] lg:pb-28">
      {/* 1. Header azul */}
      <div className="bg-onda-blue px-5 pb-5 pt-3 text-white">
        <div className="flex items-start gap-2">
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-bold leading-tight">Escalas</h1>
            <p className="truncate text-[15px] text-[#D6DAF0]">{subtitulo}</p>
          </div>
        </div>

        {/* Faixa de cultos (celular) */}
        <div className="-mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
          {!cultos
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[84px] w-24 shrink-0 rounded-2xl bg-white/20" />)
            : cultos.length === 0
              ? <p className="text-sm text-[#D6DAF0]">Nenhum culto nas próximas semanas.</p>
              : cultos.map((c) => cardCulto(c, false))}
        </div>
      </div>

      {erro ? (
        <p className="p-5 text-center text-[#5B6478]">Não foi possível carregar as escalas.</p>
      ) : (
        <div className="lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-5 lg:px-6 lg:pt-5">
          {/* Coluna lateral (desktop): cultos do mês + resumo */}
          {/* Fixa ao rolar a página, com rolagem própria na lista (acima da barra de lembrete) */}
          <aside className="sticky top-[92px] hidden max-h-[calc(100dvh-196px)] flex-col gap-3 lg:flex">
            {!cultos ? (
              <Skeleton className="h-40 w-full rounded-2xl" />
            ) : cultos.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-sm text-[#5B6478]">
                Nenhum culto nas próximas semanas.
                {isAdmin && <> <Link href="/dashboard/cultos" className="font-semibold text-onda-blue underline">Cadastrar cultos</Link></>}
              </p>
            ) : (
              <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-1 pb-1 [scrollbar-width:thin]">
                {cultos.map((c, i) => {
                  const mesC = mesDoCulto(c.inicio);
                  const novoMes = i === 0 || mesDoCulto(cultos[i - 1].inicio) !== mesC;
                  return (
                    <Fragment key={c.id}>
                      {novoMes && (
                        <p className={cn('sticky top-0 z-10 shrink-0 bg-[#F5F6FA] py-1 text-xs font-bold uppercase tracking-[0.06em] text-[#5B6478]', i > 0 && 'mt-2')}>{mesC}</p>
                      )}
                      {cardCulto(c, true)}
                    </Fragment>
                  );
                })}
              </div>
            )}
            <div className="shrink-0">{resumo}</div>
          </aside>

          <main className="flex flex-col gap-4 p-5 lg:p-0">
            {cultos && cultos.length === 0 && isAdmin && (
              <Link href="/dashboard/cultos" className="text-sm font-semibold text-onda-blue underline lg:hidden">
                Cadastrar cultos
              </Link>
            )}

            {cultoId && (
              <>
                {/* Segmented control */}
                <div role="group" aria-label="Visão" className="grid grid-cols-2 gap-1 rounded-[14px] bg-white p-1">
                  {([['ministerio', 'Por ministério'], ['culto', 'Culto inteiro']] as const).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={visao === v}
                      onClick={() => setVisao(v)}
                      className={cn('h-11 rounded-[10px] text-sm font-semibold transition-colors', visao === v ? 'bg-onda-blue text-white' : 'text-[#5B6478]')}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="lg:hidden">{resumo ?? <Skeleton className="h-28 w-full rounded-[20px]" />}</div>

                {!escala ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-[20px]" />)}
                  </div>
                ) : visao === 'ministerio' ? (
                  porMinisterio
                ) : (
                  cultoInteiro
                )}
              </>
            )}
          </main>
        </div>
      )}

      {/* 3. Barra de ação fixa (acima da barra de navegação) */}
      {escala && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-[#E3E6EF] bg-white px-5 py-3 md:bottom-0 lg:left-auto lg:right-0 lg:w-[calc(100%-344px)]">
          <button
            type="button"
            disabled={pendentes === 0 || lembrando}
            onClick={lembrar}
            className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-onda-blue text-[15px] font-bold text-white disabled:bg-[#E8E9F4] disabled:text-[#5B6478]"
          >
            <Bell aria-hidden="true" className="h-5 w-5" />
            {pendentes === 0
              ? 'Todos responderam'
              : pendentes === 1
                ? 'Lembrar 1 pessoa que não respondeu'
                : `Lembrar ${pendentes} pessoas que não responderam`}
          </button>
        </div>
      )}

      <PainelEscalar
        vaga={vaga}
        onFechar={() => setVaga(null)}
        onEscolher={escolher}
        onRemover={remover}
        origemRef={origemRef}
        lateral={isDesktop}
      />
    </div>
  );
}
