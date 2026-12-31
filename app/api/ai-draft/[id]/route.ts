import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pickDraftFields } from '@/lib/ai-draft/content';
import { draftErrorResponse, getDraftActor } from '@/lib/ai-draft/http';
import { draftActionRequest } from '@/lib/ai-draft/request';
import {
  discardDraft,
  getDraft,
  reviewDraft,
  reviseDraft,
  submitDraft,
} from '@/lib/ai-draft/service';

export const maxDuration = 120;

type Context = { params: Promise<{ id: string }> };
const isId = (id: string) => z.string().uuid().safeParse(id).success;

export async function GET(_request: Request, { params }: Context) {
  try {
    const actor = await getDraftActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { id } = await params;
    if (!isId(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    return NextResponse.json(await getDraft(id, actor));
  } catch (error) {
    return draftErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const actor = await getDraftActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { id } = await params;
    if (!isId(id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const parsed = draftActionRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }
    const body = parsed.data;
    switch (body.action) {
      case 'revise':
        return NextResponse.json(
          await reviseDraft({
            id,
            actor,
            action: body.revise,
            instruction: body.instruction,
            paragraphIndex: body.paragraphIndex,
            fields: pickDraftFields(body.fields),
          }),
        );
      case 'submit':
        await submitDraft(id, actor, pickDraftFields(body.fields));
        break;
      case 'approve':
      case 'return':
        await reviewDraft({
          id,
          actor,
          version: body.version,
          decision: body.action,
          note: body.note,
        });
        break;
      case 'discard':
        await discardDraft(id, actor);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return draftErrorResponse(error);
  }
}
