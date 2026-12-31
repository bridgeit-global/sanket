import 'server-only';

import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { DraftError } from '@/lib/ai-draft/service';
import { AiGatewayError } from '@/lib/ai/gateway';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import { hasModuleAccess } from '@/lib/db/queries';

export type InvitationActor = {
  id: string;
  isAdmin: boolean;
  canDraft: boolean;
  /** Restricted inward files are shown only to people with the register. */
  canOpenRegister: boolean;
};

/** Invitations open from the Inward register and from the Daily Programme. */
export async function canUseInvitations(userId: string): Promise<boolean> {
  const access = await Promise.all([
    hasModuleAccess(userId, 'io-register'),
    hasModuleAccess(userId, 'daily-programme'),
  ]);
  return access.some(Boolean);
}

export async function getInvitationActor(): Promise<InvitationActor | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !(await canUseInvitations(id))) return null;
  const [isAdmin, canDraft, canOpenRegister] = await Promise.all([
    isUserAdmin(id),
    hasModuleAccess(id, 'draft-letters'),
    hasModuleAccess(id, 'io-register'),
  ]);
  return { id, isAdmin, canDraft, canOpenRegister };
}

export class InvitationError extends Error {
  constructor(
    public readonly code:
      | 'not_found'
      | 'forbidden'
      | 'not_verified'
      | 'wrong_status'
      | 'possible_duplicate'
      | 'incomplete'
      | 'restricted'
      | 'wrong_message'
      | 'already_exists'
      | 'not_registered'
      | 'condolence_bulk'
      | 'own_approval',
  ) {
    super(code);
    this.name = 'InvitationError';
  }
}

const STATUS: Record<string, number> = {
  not_found: 404,
  forbidden: 403,
  own_approval: 403,
  restricted: 403,
  incomplete: 400,
  disabled: 503,
  not_configured: 503,
  limit_reached: 429,
  unavailable: 502,
  bad_reply: 502,
};

export function invitationErrorResponse(error: unknown): NextResponse {
  if (
    error instanceof InvitationError ||
    error instanceof DraftError ||
    error instanceof AiGatewayError
  ) {
    return NextResponse.json({ error: error.code }, { status: STATUS[error.code] ?? 409 });
  }
  console.error('Invitation request failed', error);
  return NextResponse.json({ error: 'failed' }, { status: 500 });
}
