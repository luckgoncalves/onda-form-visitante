'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Search, UserMinus } from 'lucide-react';
import { checkAuth } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { useDebounce } from '@/app/users/hooks/useDebounce';
import { Skeleton } from '@/components/ui/skeleton';
import { AvatarEscala } from '@/components/escalas/escala-ui';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type Pessoa = { id: string; name: string; email: string; profileImageUrl: string | null };
type Dados = { ministerio: { id: string; nome: string }; lider: Pessoa; coLider: Pessoa | null; membros: Pessoa[] };

export default function MembrosMinisterioPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { toast } = useToast();
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [resultados, setResultados] = useState<Pessoa[] | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [remover, setRemover] = useState<Pessoa | null>(null);
  const buscaDebounced = useDebounce(busca.trim(), 400);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch(`/api/ministerios/${params.id}/membros`);
      if (res.status === 403) {
        setErro('Só a liderança do ministério pode gerenciar os membros.');
        return;
      }
      if (!res.ok) throw new Error();
      setDados(await res.json());
    } catch {
      setErro('Não foi possível carregar os membros.');
    }
  }, [params.id]);

  useEffect(() => {
    checkAuth().then(({ user }) => {
      if (!user) {
        router.push('/');
        return;
      }
      carregar();
    });
  }, [router, carregar]);

  useEffect(() => {
    if (buscaDebounced.length < 2) {
      setResultados(null);
      return;
    }
    let ativo = true;
    fetch(`/api/ministerios/${params.id}/membros/buscar?q=${encodeURIComponent(buscaDebounced)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => ativo && setResultados(data.pessoas))
      .catch(() => ativo && setResultados([]));
    return () => {
      ativo = false;
    };
  }, [buscaDebounced, params.id]);

  const chamar = async (pessoa: Pessoa, url: string, init: RequestInit, sucesso: string) => {
    setOcupado(pessoa.id);
    try {
      const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error);
      }
      toast({ title: sucesso });
      await carregar();
      return true;
    } catch (e) {
      toast({ title: (e as Error).message || 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
      return false;
    } finally {
      setOcupado(null);
    }
  };

  const adicionar = async (p: Pessoa) => {
    const ok = await chamar(p, `/api/ministerios/${params.id}/membros`, { method: 'POST', body: JSON.stringify({ userId: p.id }) }, `${p.name} entrou no ministério`);
    if (ok) setResultados((atuais) => atuais?.filter((r) => r.id !== p.id) ?? null);
  };

  const confirmarRemocao = async () => {
    if (!remover) return;
    const p = remover;
    setRemover(null);
    await chamar(p, `/api/ministerios/${params.id}/membros/${p.id}`, { method: 'DELETE' }, `${p.name} saiu do ministério`);
  };

  const linhaPessoa = (p: Pessoa, papel: string | null, acao: React.ReactNode) => (
    <li key={p.id} className="flex min-h-16 items-center gap-3 py-2 pl-3 pr-1">
      <AvatarEscala nome={p.name} foto={p.profileImageUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-[#0E1024]">{p.name}</span>
        <span className="block truncate text-[13px] text-[#5B6478]">{papel ?? p.email}</span>
      </span>
      {acao}
    </li>
  );

  return (
    <div className="mt-[72px] min-h-[calc(100dvh-72px)] bg-[#F5F6FA] pb-28">
      <div className="bg-onda-blue px-5 pb-5 pt-3 text-white">
        <div className="mx-auto flex max-w-2xl items-start gap-2">
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold leading-tight">Membros</h1>
            <p className="truncate text-[15px] text-[#D6DAF0]">{dados?.ministerio.nome || ' '}</p>
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-5">
        {erro ? (
          <p className="rounded-[20px] bg-white p-5 text-center text-[#5B6478]">{erro}</p>
        ) : !dados ? (
          <Skeleton className="h-48 w-full rounded-[20px]" />
        ) : (
          <>
            <section aria-labelledby="titulo-adicionar" className="flex flex-col gap-2">
              <h2 id="titulo-adicionar" className="text-xs font-bold uppercase tracking-[0.06em] text-[#5B6478]">
                Adicionar pessoa
              </h2>
              <div className="relative">
                <label htmlFor="busca-pessoa" className="sr-only">Buscar por nome ou e-mail</label>
                <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6478]" />
                <input
                  id="busca-pessoa"
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar por nome ou e-mail"
                  autoComplete="off"
                  className="h-12 w-full rounded-xl border border-[#D6DAF0] bg-white pl-10 pr-4 text-[15px] outline-none focus:border-onda-blue"
                />
              </div>
              {busca.trim().length >= 2 && (
                <div aria-live="polite">
                  {resultados === null ? (
                    <Skeleton className="h-16 w-full rounded-[20px]" />
                  ) : resultados.length === 0 ? (
                    <p className="rounded-[20px] bg-white p-4 text-center text-[15px] text-[#5B6478]">
                      Ninguém encontrado. A pessoa precisa ter uma conta aprovada no app.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#ECEDF3] rounded-[20px] bg-white">
                      {resultados.map((p) =>
                        linhaPessoa(
                          p,
                          null,
                          <button
                            type="button"
                            onClick={() => adicionar(p)}
                            disabled={ocupado !== null}
                            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-onda-blue px-3 text-sm font-bold text-white disabled:opacity-50"
                          >
                            <Plus aria-hidden="true" className="h-4 w-4" />
                            {ocupado === p.id ? 'Adicionando…' : 'Adicionar'}
                            <span className="sr-only"> {p.name}</span>
                          </button>
                        )
                      )}
                    </ul>
                  )}
                </div>
              )}
            </section>

            <section aria-labelledby="titulo-equipe" className="flex flex-col gap-2">
              <h2 id="titulo-equipe" className="text-xs font-bold uppercase tracking-[0.06em] text-[#5B6478]">
                Equipe ({dados.membros.length + 1 + (dados.coLider ? 1 : 0)})
              </h2>
              <ul className="divide-y divide-[#ECEDF3] rounded-[20px] bg-white">
                {linhaPessoa(dados.lider, 'Líder', null)}
                {dados.coLider && linhaPessoa(dados.coLider, 'Co-líder', null)}
                {dados.membros.map((p) =>
                  linhaPessoa(
                    p,
                    null,
                    <button
                      type="button"
                      aria-label={`Remover ${p.name} do ministério`}
                      onClick={() => setRemover(p)}
                      disabled={ocupado !== null}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#B42318] hover:bg-[#F5F6FA] disabled:opacity-30"
                    >
                      <UserMinus aria-hidden="true" className="h-5 w-5" />
                    </button>
                  )
                )}
              </ul>
              {dados.membros.length === 0 && (
                <p className="text-sm text-[#5B6478]">Nenhum membro ainda. Busque acima para adicionar.</p>
              )}
            </section>
          </>
        )}
      </main>

      <AlertDialog open={!!remover} onOpenChange={(a) => !a && setRemover(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {remover?.name} do ministério?</AlertDialogTitle>
            <AlertDialogDescription>
              As páginas do ministério deixam de aparecer no menu dessa pessoa e ela não poderá mais ser escalada. Você pode adicioná-la de novo depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarRemocao} className="bg-[#B42318] hover:bg-[#912018]">Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
