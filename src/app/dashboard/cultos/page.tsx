'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { checkAuth } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type Recorrente = { id: string; nome: string; diaSemana: number; hora: string };

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export default function CultosPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [lista, setLista] = useState<Recorrente[] | null>(null);
  const [nome, setNome] = useState('');
  const [diaSemana, setDiaSemana] = useState(0);
  const [hora, setHora] = useState('10:00');
  const [salvando, setSalvando] = useState(false);
  const [remover, setRemover] = useState<Recorrente | null>(null);

  const carregar = useCallback(async () => {
    const res = await fetch('/api/escalas/recorrentes');
    if (res.ok) setLista((await res.json()).recorrentes);
  }, []);

  useEffect(() => {
    checkAuth().then(({ user }) => {
      if (!user) return router.push('/');
      if (user.role !== 'admin') return router.push('/inicio');
      carregar();
    });
  }, [router, carregar]);

  const adicionar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!nome.trim()) return;
    setSalvando(true);
    try {
      const res = await fetch('/api/escalas/recorrentes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: nome.trim(), diaSemana, hora }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      setNome('');
      toast({ title: 'Culto adicionado' });
      await carregar();
    } catch (e) {
      toast({ title: (e as Error).message || 'Não foi possível salvar.', variant: 'destructive' });
    } finally {
      setSalvando(false);
    }
  };

  const confirmarRemocao = async () => {
    if (!remover) return;
    const r = remover;
    setRemover(null);
    const res = await fetch(`/api/escalas/recorrentes/${r.id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast({ title: 'Não foi possível remover.', variant: 'destructive' });
      return;
    }
    toast({ title: 'Culto removido' });
    carregar();
  };

  const campo = 'h-12 w-full rounded-xl border border-[#D6DAF0] bg-white px-3 text-[15px] outline-none focus:border-onda-blue';

  return (
    <div className="mt-[72px] min-h-[calc(100dvh-72px)] bg-[#F5F6FA] pb-28">
      <div className="bg-onda-blue px-5 pb-5 pt-3 text-white">
        <div className="mx-auto flex max-w-2xl items-start gap-2">
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-[28px] font-bold leading-tight">Cultos</h1>
            <p className="text-[15px] text-[#D6DAF0]">Cultos fixos da semana. O app gera as próximas 8 semanas para as escalas.</p>
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-5">
        <form onSubmit={adicionar} className="grid gap-3 rounded-[20px] bg-white p-4 sm:grid-cols-[1fr_140px_110px_auto] sm:items-end">
          <div>
            <label htmlFor="culto-nome" className="mb-1 block text-sm font-semibold text-[#0E1024]">Nome</label>
            <input id="culto-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Culto manhã" className={campo} />
          </div>
          <div>
            <label htmlFor="culto-dia" className="mb-1 block text-sm font-semibold text-[#0E1024]">Dia</label>
            <select id="culto-dia" value={diaSemana} onChange={(e) => setDiaSemana(Number(e.target.value))} className={campo}>
              {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="culto-hora" className="mb-1 block text-sm font-semibold text-[#0E1024]">Hora</label>
            <input id="culto-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} required className={campo} />
          </div>
          <button
            type="submit"
            disabled={salvando || !nome.trim()}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-onda-blue px-4 text-[15px] font-bold text-white disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Adicionar
          </button>
        </form>

        {!lista ? (
          <Skeleton className="h-40 w-full rounded-[20px]" />
        ) : lista.length === 0 ? (
          <p className="rounded-[20px] bg-white p-5 text-center text-[15px] text-[#5B6478]">Nenhum culto cadastrado.</p>
        ) : (
          <ul className="divide-y divide-[#ECEDF3] rounded-[20px] bg-white px-4">
            {lista.map((r) => (
              <li key={r.id} className="flex min-h-14 items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#0E1024]">{r.nome}</p>
                  <p className="text-sm text-[#5B6478]">{DIAS[r.diaSemana]} · {r.hora}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Remover ${r.nome}`}
                  onClick={() => setRemover(r)}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[#B42318] hover:bg-[#FEF3F2]"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <AlertDialog open={!!remover} onOpenChange={(a) => !a && setRemover(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover &quot;{remover?.nome}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              Os próximos cultos sem ninguém escalado somem da agenda. Cultos que já têm escala são mantidos.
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
