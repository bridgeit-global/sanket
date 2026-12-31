import 'server-only';

import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { AiGatewayError } from '@/lib/ai/gateway';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import { hasModuleAccess } from '@/lib/db/queries';
import { DraftError, type DraftActor } from './service';

/** Signed-in user with the Draft Letters module, or null. */
export async function getDraftActor(): Promise<DraftActor | null> {
  const session = await auth();
  if (!session?.user) return null;
  if (!(await hasModuleAccess(session.user.id, 'draft-letters'))) return null;
  return { id: session.user.id, isAdmin: await isUserAdmin(session.user.id) };
}

const STATUS: Record<string, number> = {
  not_found: 404,
  forbidden: 403,
  own_approval: 403,
  disabled: 503,
  not_configured: 503,
  unavailable: 502,
  bad_reply: 502,
  limit_reached: 429,
  restricted_source: 400,
  bad_paragraph: 400,
};

/** `error` is a code. The screen shows its own message for it. */
export function draftErrorResponse(error: unknown): NextResponse {
  if (error instanceof DraftError || error instanceof AiGatewayError) {
    return NextResponse.json(
      { error: error.code },
      { status: STATUS[error.code] ?? 409 },
    );
  }
  console.error('AI draft request failed', error);
  return NextResponse.json({ error: 'failed' }, { status: 500 });
}
