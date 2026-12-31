import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getInvitationActor, invitationErrorResponse } from '@/lib/invitations/access';
import { approveLetters, listLettersForApproval } from '@/lib/invitations/service';

const approval = z.object({
  items: z
    .array(z.object({ draftId: z.string().uuid(), version: z.number().int() }))
    .min(1)
    .max(50),
});

export async function GET() {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return NextResponse.json({ letters: await listLettersForApproval(actor) });
  } catch (error) {
    return invitationErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const parsed = approval.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    return NextResponse.json(await approveLetters(actor, parsed.data.items));
  } catch (error) {
    return invitationErrorResponse(error);
  }
}
