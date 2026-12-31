import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getInvitationActor, invitationErrorResponse } from '@/lib/invitations/access';
import { invitationAction } from '@/lib/invitations/request';
import { getInvitation, runInvitationAction } from '@/lib/invitations/service';

export const maxDuration = 120;

type Context = { params: Promise<{ id: string }> };
const isId = (id: string) => z.string().uuid().safeParse(id).success;

export async function GET(_request: Request, { params }: Context) {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { id } = await params;
    if (!isId(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    return NextResponse.json(await getInvitation(id, actor));
  } catch (error) {
    return invitationErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { id } = await params;
    if (!isId(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const parsed = invitationAction.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    await runInvitationAction(id, actor, parsed.data);
    return NextResponse.json(await getInvitation(id, actor));
  } catch (error) {
    return invitationErrorResponse(error);
  }
}
