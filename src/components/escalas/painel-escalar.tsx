'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AvatarEscala } from './escala-ui';

type Situacao = 'disponivel' | 'conflito' | 'nesta_vaga' | 'indisponivel';

export type Candidato = {
  id: string;
  name: string;
  profileImageUrl: string | null;
  situacao: Situacao;
  conflito: string | null;
  outrosMinisterios: string[];
  noMes: number;
};

export type VagaSelecionada = {
  cultoId: string;
  funcaoId: string;
  ministerio: string;
  funcao: string;
  subtitulo: string; // "Dom, 04/10 · 10h · Culto manhã"
  atual: { id: string; name: string } | null;
};

const ETIQUETA: Record<Situacao, { classe: string }> = {
  disponivel: { classe: 'bg-[#E1F4EC] text-[#1E6B52]' },
  conflito: { classe: 'bg-[#FFF4DC] text-[#7A4B00]' },
  nesta_vaga: { classe: 'bg-[#E8E9F4] text-onda-blue' },
  indisponivel: { classe: 'bg-[#F5F6FA] text-[#5B6478]' },
};

function textoEtiqueta(c: Candidato) {
  if (c.situacao === 'conflito') return `Já escalado: ${c.conflito}`;
  if (c.situacao === 'nesta_vaga') return 'Escalado nesta função';
  if (c.situacao === 'indisponivel') return 'Indisponível nesta data';
  return c.outrosMinisterios.length ? `Disponível · também em ${c.outrosMinisterios.join(', ')}` : 'Disponível';
}

type Props = {
  vaga: VagaSelecionada | null;
  onFechar: () => void;
  onEscolher: (candidato: Candidato) => void;
  onRemover: () => void;
  /** Para devolver o foco à vaga que abriu */
  origemRef: React.RefObject<HTMLElement | null>;
  lateral: boolean; // desktop: drawer lateral de 420px
};

/** Painel de escalar: lista só os membros do ministério da vaga */
export function PainelEscalar({ vaga, onFechar, onEscolher, onRemover, origemRef, lateral }: Props) {
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  const [erro, setErro] = useState(false);
  const tituloRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!vaga) return;
    let ativo = true;
    setCandidatos(null);
    setErro(false);
    fetch(`/api/escalas/cultos/${vaga.cultoId}/candidatos?funcaoId=${vaga.funcaoId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => ativo && setCandidatos(data.candidatos))
      .catch(() => ativo && setErro(true));
    return () => {
      ativo = false;
    };
  }, [vaga]);

  const primeiroNome = vaga?.atual?.name.trim().split(/\s+/)[0];

  return (
    <Drawer open={!!vaga} onOpenChange={(a) => !a && onFechar()} direction={lateral ? 'right' : 'bottom'} handleOnly={lateral} noBodyStyles>
      <DrawerContent
        side={lateral ? 'right' : 'bottom'}
        hideCloseButton
        overlayClassName="bg-[rgba(22,22,22,.45)]"
        className={cn(
          'flex flex-col gap-0 border-0 bg-white p-0',
          lateral ? 'h-full w-[420px] max-w-[100vw] sm:max-w-[420px]' : 'max-h-[80dvh] rounded-t-[24px]'
        )}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          tituloRef.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          origemRef.current?.focus();
        }}
      >
        {!lateral && <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#D5D8E3]" />}
        <div className="flex shrink-0 items-start justify-between gap-2 px-5 pt-3">
          <div className="min-w-0">
            <DrawerTitle ref={tituloRef} tabIndex={-1} className="text-xl font-bold text-[#0E1024] focus:outline-none">
              {vaga ? `${vaga.ministerio} · ${vaga.funcao}` : ''}
            </DrawerTitle>
            <p className="text-sm text-[#5B6478]">{vaga?.subtitulo}</p>
          </div>
          <DrawerClose asChild>
            <button type="button" aria-label="Fechar" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#5B6478] hover:bg-[#F5F6FA]">
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </DrawerClose>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
          {erro ? (
            <p className="py-6 text-center text-sm text-[#5B6478]">Não foi possível carregar os membros.</p>
          ) : !candidatos ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-2xl" />
              ))}
            </div>
          ) : candidatos.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#5B6478]">Nenhum membro neste ministério.</p>
          ) : (
            <>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-[#5B6478]">
                Membros de {vaga?.ministerio} ({candidatos.length})
              </p>
              <ul className="space-y-2">
                {candidatos.map((c) => {
                  const etiquetaId = `etiqueta-${c.id}`;
                  const bloqueado = c.situacao === 'indisponivel' || c.situacao === 'nesta_vaga';
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={bloqueado}
                        aria-describedby={etiquetaId}
                        onClick={() => onEscolher(c)}
                        className={cn(
                          'flex min-h-16 w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-onda-blue/40',
                          c.situacao === 'nesta_vaga' ? 'border-2 border-onda-blue' : 'border-[#E3E6EF] hover:bg-[#F8F9FC]',
                          c.situacao === 'indisponivel' && 'opacity-60',
                          bloqueado && 'cursor-not-allowed hover:bg-transparent'
                        )}
                      >
                        <AvatarEscala nome={c.name} foto={c.profileImageUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-bold text-[#0E1024]">{c.name}</span>
                          <span id={etiquetaId} className={cn('mt-1 inline-block max-w-full truncate rounded-lg px-2 py-0.5 text-xs font-semibold', ETIQUETA[c.situacao].classe)}>
                            {textoEtiqueta(c)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-base font-bold text-onda-blue">{c.noMes}</span>
                          <span className="block text-[11px] text-[#5B6478]">no mês</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[13px] text-[#5B6478]">
                Só aparecem membros deste ministério. O número à direita é quantas escalas a pessoa já tem no mês,
                somando todos os ministérios.
              </p>
            </>
          )}

          {vaga?.atual && (
            <button
              type="button"
              onClick={onRemover}
              className="mt-4 h-12 w-full rounded-xl border-[1.5px] border-[#B42318] text-[15px] font-semibold text-[#B42318] hover:bg-[#FEF3F2]"
            >
              Remover {primeiroNome} da escala
            </button>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
