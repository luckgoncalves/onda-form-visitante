import { NextRequest, NextResponse } from 'next/server';
import { checkAuth } from '@/app/actions';
import prisma from '@/lib/prisma';
import { sendPushToUser } from '@/lib/push';
import { PUSH_ENDPOINT_COOKIE } from '@/lib/push-cookie';

// POST /api/push/subscribe — liga a subscription deste aparelho à conta logada (e só a ela).
// `sincronizar: true` é a reconfirmação silenciosa feita ao abrir o app, sem push de boas-vindas.
export async function POST(req: NextRequest) {
  const { user } = await checkAuth();
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  const body = await req.json();
  const { endpoint, keys, sincronizar } = body as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    sincronizar?: boolean;
  };

  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
  }

  // O aparelho recebe as notificações só de quem está logado nele
  await prisma.pushSubscription.deleteMany({
    where: { endpoint, userId: { not: user.id } },
  });

  await prisma.pushSubscription.upsert({
    where: {
      userId_endpoint: {
        userId: user.id,
        endpoint: endpoint.slice(0, 500),
      },
    },
    create: {
      userId: user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
    update: {
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  });

  if (!sincronizar) {
    // Envia notificação de boas-vindas para confirmar que o pipeline funciona
    sendPushToUser(user.id, {
      title: 'Notificações ativadas ✓',
      body: 'Você receberá alertas de chamados e atualizações.',
      url: '/',
    }).catch(() => {});
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(PUSH_ENDPOINT_COOKIE, endpoint, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  });
  return res;
}

// DELETE /api/push/subscribe — remove a subscription do usuário
export async function DELETE(req: NextRequest) {
  const { user } = await checkAuth();
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  const { endpoint } = await req.json() as { endpoint: string };

  if (!endpoint) {
    return NextResponse.json({ error: 'Endpoint obrigatório' }, { status: 400 });
  }

  await prisma.pushSubscription.deleteMany({
    where: { userId: user.id, endpoint },
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(PUSH_ENDPOINT_COOKIE);
  return res;
}
