import { NextResponse } from 'next/server';
import { z } from 'zod';
import { hasModuleAccess } from '@/lib/db/queries';
import { aiImages } from '@/lib/invitations/request';
import { getSecretaryActor, secretaryErrorResponse } from '@/lib/secretary/access';
import { checkReply, getReplyCheck } from '@/lib/secretary/reply-check';

export const maxDuration = 120;

const id = z.string().uuid();
const part = z.object({ images: aiImages, text: z.string().trim().max(20_000) });

export async function GET(request: Request) {
  try {
    const actor = await getSecretaryActor();
    if (!actor || !(await hasModuleAccess(actor.id, 'io-register'))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }
    const params = new URL(request.url).searchParams;
    const reply = id.safeParse(params.get('reply'));
    const original = id.safeParse(params.get('original'));
    if (!reply.success || !original.success) {
      return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }
    return NextResponse.json({ check: await getReplyCheck(reply.data, original.data) });
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getSecretaryActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const parsed = z
      .object({ replyId: id, originalId: id, reply: part, original: part })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    await checkReply({ actor, ...parsed.data });
    return NextResponse.json({
      check: await getReplyCheck(parsed.data.replyId, parsed.data.originalId),
    });
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}
