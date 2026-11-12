'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { checkAuth } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type Funcao = { id: string; nome: string; ordem: number };

export default function FuncoesEscalaPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [ministerioId, setMinisterioId] = useState<string | null>(null);
  const [ministerio, setMinisterio] = useState<string>('');
  const [funcoes, setFuncoes] = useState<Funcao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState('');
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);
  const [excluir, setExcluir] = useState<Funcao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/ministerios/${id}/funcoes`);
      if (res.status === 403) {
        setErro('Só a liderança do ministério pode configurar as funções.');
        return;
      }
      if (!res.ok) throw new Error();
      const data = await res.json();
      setMinisterio(data.ministerio.nome);
      setFuncoes(data.funcoes);
    } catch {
      setErro('Não foi possível carregar as funções.');
    }
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('ministerio');
    checkAuth().then(({ user }) => {
      if (!user) {
        router.push('/');
        return;
      }
      if (!id) {
        setErro('Ministério não informado.');
        return;
      }
      setMinisterioId(id);
      carregar(id);
    });
  }, [router, carregar]);

  const chamar = async (url: string, init: RequestInit, sucesso?: string) => {
    if (!ministerioId) return false;
    setOcupado(true);
    try {
      const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error);
      }
      if (sucesso) toast({ title: sucesso });
      await carregar(ministerioId);
      return true;
    } catch (e) {
      toast({ title: (e as Error).message || 'Não foi possível salvar. Tente de novo.', variant: 'destructive' });
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const adicionar = async (ev: FormEvent) => {
    ev.preventDefault();
    const nome = novo.trim();
    if (!nome) return;
    if (await chamar(`/api/ministerios/${ministerioId}/funcoes`, { method: 'POST', body: JSON.stringify({ nome }) })) setNovo('');
  };

  const renomear = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!editando?.nome.trim()) return;
    if (await chamar(`/api/ministerios/${ministerioId}/funcoes/${editando.id}`, { method: 'PATCH', body: JSON.stringify({ nome: editando.nome.trim() }) })) {
      setEditando(null);
    }
  };

  const mover = (f: Funcao, mover: 'cima' | 'baixo') =>
    chamar(`/api/ministerios/${ministerioId}/funcoes/${f.id}`, { method: 'PATCH', body: JSON.stringify({ mover }) });

  const confirmarExclusao = async () => {
    if (!excluir) return;
    const f = excluir;
    setExcluir(null);
    await chamar(`/api/ministerios/${ministerioId}/funcoes/${f.id}`, { method: 'DELETE' }, 'Função removida');
  };

  const botaoIcone = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#5B6478] hover:bg-[#F5F6FA] disabled:opacity-30';

  return (
    <div className="mt-[72px] min-h-[calc(100dvh-72px)] bg-[#F5F6FA] pb-28">
      <div className="bg-onda-blue px-5 pb-5 pt-3 text-white">
        <div className="mx-auto flex max-w-2xl items-start gap-2">
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold leading-tight">Funções da escala</h1>
            <p className="truncate text-[15px] text-[#D6DAF0]">{ministerio || ' '}</p>
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-5">
        {erro ? (
          <p className="rounded-[20px] bg-white p-5 text-center text-[#5B6478]">{erro}</p>
        ) : !funcoes ? (
          <Skeleton className="h-48 w-full rounded-[20px]" />
        ) : (
          <>
            <p className="text-sm text-[#5B6478]">
              Cada função é uma vaga no culto. Para duas pessoas na mesma função, crie &quot;Vocal 1&quot; e &quot;Vocal 2&quot;.
            </p>

            <form onSubmit={adicionar} className="flex gap-2">
              <label htmlFor="nova-funcao" className="sr-only">Nova função</label>
              <input
                id="nova-funcao"
                value={novo}
                onChange={(e) => setNovo(e.target.value)}
                maxLength={60}
                placeholder="Ex.: Vocal 1, Câmera, Recepção"
                className="h-12 min-w-0 flex-1 rounded-xl border border-[#D6DAF0] bg-white px-4 text-[15px] outline-none focus:border-onda-blue"
              />
              <button
                type="submit"
                disabled={ocupado || !novo.trim()}
                className="flex h-12 shrink-0 items-center gap-1.5 rounded-xl bg-onda-blue px-4 text-[15px] font-bold text-white disabled:opacity-50"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Adicionar
              </button>
            </form>

            {funcoes.length === 0 ? (
              <p className="rounded-[20px] bg-white p-5 text-center text-[15px] text-[#5B6478]">Nenhuma função cadastrada ainda.</p>
            ) : (
              <ul className="divide-y divide-[#ECEDF3] rounded-[20px] bg-white px-2">
                {funcoes.map((f, i) => (
                  <li key={f.id} className="flex min-h-14 items-center gap-1 py-1">
                    {editando?.id === f.id ? (
                      <form onSubmit={renomear} className="flex flex-1 items-center gap-1 pl-2">
                        <label htmlFor={`ed-${f.id}`} className="sr-only">Nome da função</label>
                        <input
                          id={`ed-${f.id}`}
                          autoFocus
                          value={editando.nome}
                          maxLength={60}
                          onChange={(e) => setEditando({ id: f.id, nome: e.target.value })}
                          onKeyDown={(e) => e.key === 'Escape' && setEditando(null)}
                          className="h-11 min-w-0 flex-1 rounded-xl border border-onda-blue px-3 text-[15px] outline-none"
                        />
                        <button type="submit" aria-label="Salvar nome" disabled={ocupado} className={botaoIcone}>
                          <Check aria-hidden="true" className="h-5 w-5 text-onda-blue" />
                        </button>
                        <button type="button" aria-label="Cancelar" onClick={() => setEditando(null)} className={botaoIcone}>
                          <X aria-hidden="true" className="h-5 w-5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 truncate pl-2 text-[15px] font-semibold text-[#0E1024]">{f.nome}</span>
                        <button type="button" aria-label={`Subir ${f.nome}`} disabled={ocupado || i === 0} onClick={() => mover(f, 'cima')} className={botaoIcone}>
                          <ArrowUp aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={`Descer ${f.nome}`} disabled={ocupado || i === funcoes.length - 1} onClick={() => mover(f, 'baixo')} className={botaoIcone}>
                          <ArrowDown aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={`Renomear ${f.nome}`} onClick={() => setEditando({ id: f.id, nome: f.nome })} className={botaoIcone}>
                          <Pencil aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={`Excluir ${f.nome}`} onClick={() => setExcluir(f)} className={botaoIcone}>
                          <Trash2 aria-hidden="true" className="h-4 w-4 text-[#B42318]" />
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {ministerioId && (
              <button
                type="button"
                onClick={() => router.push(`/escalas?ministerio=${ministerioId}`)}
                className="h-12 rounded-xl border-[1.5px] border-onda-blue text-[15px] font-semibold text-onda-blue"
              >
                Montar escala
              </button>
            )}
          </>
        )}
      </main>

      <AlertDialog open={!!excluir} onOpenChange={(a) => !a && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a função &quot;{excluir?.nome}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              As pessoas escaladas nessa função em cultos futuros saem da escala. O histórico dos cultos passados é mantido.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarExclusao} className="bg-[#B42318] hover:bg-[#912018]">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
