import prisma from '@/lib/prisma';

// Regras compartilhadas das escalas (servidor)

export const TZ = 'America/Sao_Paulo';
const OFFSET = '-03:00'; // Brasil sem horário de verão desde 2019

/** "2026-10-04" no fuso de São Paulo */
export function dataLocal(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Dia da semana (0 = domingo) de uma data "aaaa-mm-dd" */
function diaSemanaDe(data: string) {
  return new Date(`${data}T12:00:00${OFFSET}`).getUTCDay();
}

function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00${OFFSET}`);
  d.setUTCDate(d.getUTCDate() + dias);
  return dataLocal(d);
}

/** "Dom, 04/10 às 10h" */
export function rotuloCulto(inicio: Date) {
  const semana = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'short' }).format(inicio).replace('.', '');
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(inicio);
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(inicio);
  const h = hora.endsWith(':00') ? `${parseInt(hora, 10)}h` : hora.replace(':', 'h');
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${dia} às ${h}`;
}

/** "Dom, 04/10" */
export function rotuloDia(inicio: Date) {
  return rotuloCulto(inicio).split(' às ')[0];
}

/** Quadro de detalhes dos e-mails de escala */
export function detalhesEscala(ministerio: string, funcao: string, inicio: Date): [string, string][] {
  return [
    ['Ministério', ministerio.trim()],
    ['Função', funcao],
    ['Culto', rotuloCulto(inicio)],
  ];
}

/**
 * Garante os cultos gerados pelos cultos recorrentes entre duas datas ("aaaa-mm-dd", inclusive).
 * Idempotente: a combinação (recorrente, início) é única.
 */
export async function garantirCultos(de: string, ate: string) {
  const recorrentes = await prisma.cultoRecorrente.findMany({ where: { ativo: true } });
  if (!recorrentes.length) return;

  const novos: { nome: string; inicio: Date; recorrenteId: string }[] = [];
  for (let data = de; data <= ate; data = somarDias(data, 1)) {
    const semana = diaSemanaDe(data);
    for (const r of recorrentes) {
      if (r.diaSemana === semana) novos.push({ nome: r.nome, inicio: new Date(`${data}T${r.hora}:00${OFFSET}`), recorrenteId: r.id });
    }
  }
  if (novos.length) await prisma.culto.createMany({ data: novos, skipDuplicates: true });
}

/** Ministérios que a pessoa lidera (líder ou co-líder) e se é admin */
export async function permissoesEscala(user: { id: string; role: string }) {
  const isAdmin = user.role === 'admin';
  const liderados = await prisma.ministerio.findMany({
    where: isAdmin ? {} : { OR: [{ liderId: user.id }, { coLiderId: user.id }] },
    select: { id: true },
  });
  return { isAdmin, lideraIds: new Set(liderados.map((m) => m.id)) };
}

/** Pessoas vinculadas ao ministério (líder, co-líder e membros) */
export async function membrosDoMinisterio(ministerioId: string) {
  const m = await prisma.ministerio.findUnique({
    where: { id: ministerioId },
    select: {
      lider: { select: { id: true, name: true, profileImageUrl: true } },
      coLider: { select: { id: true, name: true, profileImageUrl: true } },
      membros: { select: { user: { select: { id: true, name: true, profileImageUrl: true } } } },
    },
  });
  if (!m) return [];
  const todos = [m.lider, m.coLider, ...m.membros.map((x) => x.user)].filter(Boolean) as {
    id: string;
    name: string;
    profileImageUrl: string | null;
  }[];
  return Array.from(new Map(todos.map((u) => [u.id, u])).values());
}

/** Início e fim do mês ("aaaa-mm") como datas locais "aaaa-mm-dd" */
export function limitesDoMes(mes: string) {
  const [ano, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

/** Janela UTC de um mês local, para filtrar Culto.inicio */
export function janelaDoMes(mes: string) {
  const { de, ate } = limitesDoMes(mes);
  return { gte: new Date(`${de}T00:00:00${OFFSET}`), lte: new Date(`${ate}T23:59:59${OFFSET}`) };
}

export function mesDe(inicio: Date) {
  return dataLocal(inicio).slice(0, 7);
}

export { somarDias };
