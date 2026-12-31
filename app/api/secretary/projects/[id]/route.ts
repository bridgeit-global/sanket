import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSecretaryActor, secretaryErrorResponse } from '@/lib/secretary/access';
import { decideClosure, getClosure, proposeClosure } from '@/lib/secretary/closure';
import { getFileNote, writeFileNote } from '@/lib/secretary/file-note';

export const maxDuration = 120;

type Context = { params: Promise<{ id: string }> };

const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('write_note') }),
  z.object({ action: z.literal('propose_closure'), note: z.string().trim().min(10).max(5000) }),
  z.object({
    action: z.literal('decide_closure'),
    decision: z.enum(['close', 'return', 'reopen', 'keep_closed']),
    note: z.string().trim().max(2000),
  }),
]);

async function open(params: Context['params']) {
  const [actor, { id }] = await Promise.all([getSecretaryActor(), params]);
  if (!actor?.can.projects || !z.string().uuid().safeParse(id).success) return null;
  return { actor, id };
}

const load = async (id: string, actor: { id: string; isAdmin: boolean }) => {
  const [note, closure] = await Promise.all([getFileNote(id), getClosure(id)]);
  return {
    note,
    closure,
    isAdmin: actor.isAdmin,
    ownProposal: closure.current?.proposedBy === actor.id,
  };
};
export type ProjectSecretary = Awaited<ReturnType<typeof load>>;

export async function GET(_request: Request, { params }: Context) {
  try {
    const found = await open(params);
    if (!found) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return NextResponse.json(await load(found.id, found.actor));
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const found = await open(params);
    if (!found) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const parsed = action.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    const { id, actor } = found;
    if (parsed.data.action === 'write_note') await writeFileNote(id, actor);
    else if (parsed.data.action === 'propose_closure') {
      await proposeClosure(id, actor.id, parsed.data.note);
    } else await decideClosure(id, actor, parsed.data.decision, parsed.data.note);
    return NextResponse.json(await load(id, actor));
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}
