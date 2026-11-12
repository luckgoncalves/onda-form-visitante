'use client';

import { cn } from '@/lib/utils';

export type StatusEscala = 'PENDENTE' | 'CONFIRMADO' | 'RECUSADO';

export const STATUS_ESCALA: Record<StatusEscala, { label: string; cor: string }> = {
  CONFIRMADO: { label: 'Confirmado', cor: '#2E9E6E' },
  PENDENTE: { label: 'Aguardando resposta', cor: '#5290BD' },
  RECUSADO: { label: 'Recusou', cor: '#C9452F' },
};

const TZ = 'America/Sao_Paulo';

/** Status com bolinha (nunca só a cor: sempre com o texto) */
export function StatusComPonto({ status, className }: { status: StatusEscala; className?: string }) {
  const s = STATUS_ESCALA[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] text-[#5B6478]', className)}>
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.cor }} />
      {s.label}
    </span>
  );
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?';
}

/** Avatar quadrado arredondado (40px, raio 12px) */
export function AvatarEscala({ nome, foto }: { nome: string; foto?: string | null }) {
  if (foto) return <img src={foto} alt="" aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl object-cover" />;
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5F4FE] text-sm font-bold text-onda-blue">
      {iniciais(nome)}
    </span>
  );
}

// ─── Datas (fuso de São Paulo) ──────────────────────────────────────────────

function partes(inicio: string | Date) {
  const d = new Date(inicio);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...o }).format(d);
  const semana = fmt({ weekday: 'short' }).replace('.', '');
  const hora = fmt({ hour: '2-digit', minute: '2-digit' });
  return {
    semana: semana.charAt(0).toUpperCase() + semana.slice(1),
    dia: fmt({ day: 'numeric' }),
    diaMes: fmt({ day: '2-digit', month: '2-digit' }),
    hora: hora.endsWith(':00') ? `${parseInt(hora, 10)}h` : hora.replace(':', 'h'),
  };
}

export function dataCulto(inicio: string | Date) {
  return partes(inicio);
}

/** "Dom, 04/10 · 10h · Culto manhã" */
export function rotuloCultoCompleto(inicio: string | Date, nome: string) {
  const p = partes(inicio);
  return `${p.semana}, ${p.diaMes} · ${p.hora} · ${nome}`;
}

/** Período do culto pelo horário: Manhã, Tarde ou Noite */
export function periodo(inicio: string | Date) {
  const h = parseInt(new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(inicio)), 10);
  return h < 12 ? 'Manhã' : h < 18 ? 'Tarde' : 'Noite';
}

export function nomeDoMes(mes: string) {
  const [ano, m] = mes.split('-').map(Number);
  const nome = new Date(Date.UTC(ano, m - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${ano}`;
}

export function somarMes(mes: string, delta: number) {
  const [ano, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(ano, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
