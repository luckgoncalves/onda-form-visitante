import { NextResponse } from 'next/server';
import { checkAuth } from '@/app/actions';

type Usuario = NonNullable<Awaited<ReturnType<typeof checkAuth>>['user']>;
type Resultado = { user: Usuario; erro?: never } | { user?: never; erro: NextResponse };

/** Rotas de API: exige pessoa logada (e aprovada) */
export async function exigirLogin(): Promise<Resultado> {
  const { user } = await checkAuth();
  if (!user) return { erro: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) };
  return { user };
}

/** Rotas de API: exige administrador */
export async function exigirAdmin(): Promise<Resultado> {
  const auth = await exigirLogin();
  if (auth.erro) return auth;
  if (auth.user.role !== 'admin') {
    return { erro: NextResponse.json({ error: 'Acesso negado' }, { status: 403 }) };
  }
  return auth;
}
