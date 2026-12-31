import { NextResponse } from 'next/server';
import { pickDraftFields } from '@/lib/ai-draft/content';
import { draftErrorResponse, getDraftActor } from '@/lib/ai-draft/http';
import { generateRequest } from '@/lib/ai-draft/request';
import { generateDraft, listDrafts } from '@/lib/ai-draft/service';
import { hasModuleAccess } from '@/lib/db/queries';

export const maxDuration = 120;

export async function GET() {
  try {
    const actor = await getDraftActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return NextResponse.json({ drafts: await listDrafts(actor), isAdmin: actor.isAdmin });
  } catch (error) {
    return draftErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getDraftActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const parsed = generateRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }
    // Register details may only be used by people who can open the register.
    if (
      parsed.data.sources.length > 0 &&
      !(await hasModuleAccess(actor.id, 'io-register'))
    ) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }
    const draft = await generateDraft({
      ...parsed.data,
      actor,
      fields: pickDraftFields(parsed.data.fields),
    });
    return NextResponse.json(draft, { status: 201 });
  } catch (error) {
    return draftErrorResponse(error);
  }
}
