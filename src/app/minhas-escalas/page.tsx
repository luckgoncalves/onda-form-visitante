'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CalendarX2, Check, X } from 'lucide-react';
import { checkAuth } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { dataCulto, StatusComPonto, StatusEscala } from '@/components/escalas/escala-ui';

type MinhaEscala = {
  id: string;
  status: StatusEscala;
  culto: { id: string; nome: string; inicio: string };
  funcao: string;
  ministerio: string;
  indisponivel: boolean;
  tambemEm: string[];
};

type Dados = {
  escalas: MinhaEscala[];
  pendentes: number;
  ministerios: string[];
  datas: string[];
  indisponiveis: string[];
};

function rotuloData(data: string) {
  const d = new Date(`${data}T12:00:00-03:00`);
  const semana = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(d).replace('.', '');
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(d);
  return { semana: semana.charAt(0).toUpperCase() + semana.slice(1), dia };
}

// Agrupa as datas (AAAA-MM-DD, já ordenadas) por mês: [['Dezembro', [...]], ['Janeiro', [...]]]
function agruparPorMes(datas: string[]) {
  const grupos = new Map<string, string[]>();
  for (const data of datas) {
    const mes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long' }).format(new Date(`${data}T12:00:00-03:00`));
    const nome = mes.charAt(0).toUpperCase() + mes.slice(1);
    grupos.set(nome, [...(grupos.get(nome) ?? []), data]);
  }
  return Array.from(grupos);
}

export default function MinhasEscalasPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState(false);
  const [mudando, setMudando] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/minhas-escalas');
      if (!res.ok) throw new Error();
      setDados(await res.json());
    } catch {
      setErro(true);
    }
  }, []);

  useEffect(() => {
    checkAuth().then(({ user }) => {
      if (!user) {
        router.push('/');
        return;
      }
      carregar();
    });
  }, [router, carregar]);

  const responder = async (e: MinhaEscala, status: StatusEscala) => {
    if (!dados) return;
    const anterior = dados;
    setSalvando(e.id);
    // Otimista: atualiza o card e o contador
    const escalas = dados.escalas.map((x) => (x.id === e.id ? { ...x, status } : x));
    setDados({ ...dados, escalas, pendentes: escalas.filter((x) => x.status === 'PENDENTE').length });
    setMudando((s) => {
      const n = new Set(s);
      n.delete(e.id);
      return n;
    });
    try {
      const res = await fetch(`/api/minhas-escalas/${e.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      toast({
        title: status === 'CONFIRMADO' ? 'Presença confirmada' : status === 'RECUSADO' ? 'Recusa enviada à liderança' : 'Resposta desfeita',
      });
    } catch {
      setDados(anterior);
      toast({ title: 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
    } finally {
      setSalvando(null);
    }
  };

  const alternarIndisponivel = async (data: string) => {
    if (!dados) return;
    const anterior = dados;
    const marcado = dados.indisponiveis.includes(data);
    const indisponiveis = marcado ? dados.indisponiveis.filter((d) => d !== data) : [...dados.indisponiveis, data];
    const escalas = dados.escalas.map((x) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(x.culto.inicio)) === data
        ? { ...x, indisponivel: !marcado }
        : x
    );
    setDados({ ...dados, indisponiveis, escalas });
    try {
      const res = marcado
        ? await fetch(`/api/minhas-escalas/indisponibilidade?data=${data}`, { method: 'DELETE' })
        : await fetch('/api/minhas-escalas/indisponibilidade', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data }),
          });
      if (!res.ok) throw new Error();
      const r = rotuloData(data);
      toast({ title: marcado ? `${r.semana}, ${r.dia}: você está disponível` : `${r.semana}, ${r.dia}: marcado que você não pode servir` });
    } catch {
      setDados(anterior);
      toast({ title: 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
    }
  };

  const cardEscala = (e: MinhaEscala) => {
    const d = dataCulto(e.culto.inicio);
    const respondida = e.status !== 'PENDENTE' && !mudando.has(e.id);
    const ocupado = salvando === e.id;
    return (
      <li
        key={e.id}
        className={cn(
          'rounded-[20px] border bg-white p-4',
          e.status === 'PENDENTE' ? 'border-[#5290BD]' : 'border-[#E3E6EF]'
        )}
      >
        <div className="flex gap-3">
          <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#E8E9F4] py-2 text-onda-blue">
            <span className="text-xs font-semibold uppercase">{d.semana}</span>
            <span className="text-2xl font-bold leading-tight">{d.dia}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.04em] text-[#5B6478]">{e.ministerio}</p>
            <p className="truncate text-base font-bold text-[#0E1024]">{e.funcao}</p>
            <p className="text-sm text-[#5B6478]">
              {d.diaMes} · {d.hora} · {e.culto.nome}
            </p>
            <StatusComPonto status={e.status} className="mt-1" />
          </div>
        </div>

        {e.tambemEm.length > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF4DC] px-3 py-2 text-[13px] text-[#7A4B00]">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Você também está escalado neste culto: {e.tambemEm.join(', ')}
          </p>
        )}
        {e.indisponivel && e.status !== 'RECUSADO' && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#F5F6FA] px-3 py-2 text-[13px] text-[#5B6478]">
            <CalendarX2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Você marcou este dia como indisponível. Avise a liderança recusando a escala.
          </p>
        )}

        {respondida ? (
          <button
            type="button"
            onClick={() => setMudando((s) => new Set(s).add(e.id))}
            className="mt-3 min-h-11 text-sm font-semibold text-onda-blue"
          >
            Mudar resposta
          </button>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => responder(e, 'RECUSADO')}
              className={cn(
                'flex h-12 items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-[15px] font-semibold disabled:opacity-60',
                e.status === 'RECUSADO' ? 'border-[#C9452F] bg-[#FEF3F2] text-[#B42318]' : 'border-[#D6DAF0] text-[#B42318]'
              )}
            >
              <X aria-hidden="true" className="h-4 w-4" />
              Não posso
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => responder(e, 'CONFIRMADO')}
              className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-onda-blue text-[15px] font-bold text-white disabled:opacity-60"
            >
              <Check aria-hidden="true" className="h-4 w-4" />
              Confirmar
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mt-[72px] min-h-[calc(100dvh-72px)] bg-[#F5F6FA] pb-28">
      <div className="bg-onda-blue px-5 pb-5 pt-3 text-white">
        <div className="mx-auto flex max-w-3xl items-start gap-2">
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-bold leading-tight">Minhas escalas</h1>
            <p className="text-[15px] text-[#D6DAF0]">
              {!dados
                ? 'Carregando…'
                : dados.pendentes === 0
                  ? 'Nenhuma escala aguardando resposta'
                  : dados.pendentes === 1
                    ? '1 escala aguardando sua resposta'
                    : `${dados.pendentes} escalas aguardando sua resposta`}
            </p>
            {dados && dados.ministerios.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {dados.ministerios.map((m) => (
                  <span key={m} className="rounded-full border border-white/[.22] bg-white/10 px-3 py-1 text-[13px] font-semibold">
                    {m.trim()}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 p-5">
        {erro ? (
          <p className="text-center text-[#5B6478]">Não foi possível carregar suas escalas.</p>
        ) : !dados ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 w-full rounded-[20px]" />)}
          </div>
        ) : (
          <>
            <section aria-labelledby="titulo-proximas">
              <h2 id="titulo-proximas" className="mb-3 text-lg font-bold text-[#0E1024]">Próximas escalas</h2>
              {dados.escalas.length === 0 ? (
                <p className="rounded-[20px] bg-white p-5 text-center text-[15px] text-[#5B6478]">
                  Você não está escalado nos próximos cultos.
                </p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">{dados.escalas.map(cardEscala)}</ul>
              )}
            </section>

            <section aria-labelledby="titulo-indisp" className="rounded-[20px] border border-[#E3E6EF] bg-white p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3F2] text-[#B42318]">
                  <CalendarX2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 id="titulo-indisp" className="text-lg font-bold leading-tight text-[#0E1024]">Tem algum dia que você não pode servir?</h2>
                  <p className="mt-1 text-sm text-[#5B6478]">
                    <strong className="font-semibold text-[#0E1024]">Toque no dia</strong> para avisar que não pode. A liderança não te escala nesses dias, em nenhum ministério.
                  </p>
                </div>
              </div>

              {dados.datas.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-[#F5F6FA] p-4 text-center text-[15px] text-[#5B6478]">Nenhum culto programado nas próximas semanas.</p>
              ) : (
                <>
                  <p aria-live="polite" className={cn(
                    'mt-4 rounded-xl px-3 py-2 text-[13px] font-semibold',
                    dados.indisponiveis.length ? 'bg-[#FEF3F2] text-[#B42318]' : 'bg-[#EAF6F0] text-[#1E7A52]'
                  )}>
                    {dados.indisponiveis.length === 0
                      ? 'Você está disponível em todos os dias abaixo.'
                      : dados.indisponiveis.length === 1
                        ? '1 dia marcado como "não posso".'
                        : `${dados.indisponiveis.length} dias marcados como "não posso".`}
                  </p>

                  {agruparPorMes(dados.datas).map(([mes, datas]) => (
                    <div key={mes} className="mt-4">
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-[#5B6478]">{mes}</h3>
                      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                        {datas.map((data) => {
                          const marcado = dados.indisponiveis.includes(data);
                          const r = rotuloData(data);
                          return (
                            <li key={data}>
                              <button
                                type="button"
                                aria-pressed={marcado}
                                aria-label={`${r.semana}, ${r.dia}: ${marcado ? 'não posso servir' : 'disponível'}`}
                                onClick={() => alternarIndisponivel(data)}
                                className={cn(
                                  'flex min-h-[84px] w-full flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] px-1 py-2 transition-colors active:scale-[0.97]',
                                  marcado
                                    ? 'border-[#C9452F] bg-[#FEF3F2] text-[#B42318]'
                                    : 'border-[#D6DAF0] bg-white text-[#0E1024] hover:border-onda-blue/40 hover:bg-[#F8F9FC]'
                                )}
                              >
                                <span className="text-xs font-semibold uppercase">{r.semana}</span>
                                <span className="text-base font-bold leading-none">{r.dia}</span>
                                <span className={cn(
                                  'mt-0.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  marcado ? 'bg-[#C9452F] text-white' : 'bg-[#EAF6F0] text-[#1E7A52]'
                                )}>
                                  {marcado ? <X aria-hidden="true" className="h-3 w-3" /> : <Check aria-hidden="true" className="h-3 w-3" />}
                                  {marcado ? 'Não posso' : 'Posso'}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}

                  <p className="mt-4 text-[13px] text-[#5B6478]">Mudou de ideia? É só tocar de novo no dia. Fica salvo na hora.</p>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
