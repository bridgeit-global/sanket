import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getInvitationActor, invitationErrorResponse } from '@/lib/invitations/access';
import { getInvitationFileUrl } from '@/lib/invitations/service';

/** Cards are private. Each click gets a link that works for five minutes. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { fileId } = await params;
    if (!z.string().uuid().safeParse(fileId).success) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    return NextResponse.redirect(await getInvitationFileUrl(fileId, actor), {
      headers: { 'cache-control': 'no-store' },
    });
  } catch (error) {
    return invitationErrorResponse(error);
  }
}
