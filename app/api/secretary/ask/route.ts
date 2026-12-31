import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSecretaryActor, secretaryErrorResponse } from '@/lib/secretary/access';
import { askSecretary } from '@/lib/secretary/ask';

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const actor = await getSecretaryActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const parsed = z
      .object({ question: z.string().trim().min(3).max(1000) })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    return NextResponse.json(await askSecretary(actor, parsed.data.question));
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}
