import 'server-only';

import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { AiGatewayError } from '@/lib/ai/gateway';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import { hasModuleAccess } from '@/lib/db/queries';

/** What the secretary may look at for this person: only modules they can open. */
export type SecretaryAccess = {
  letters: boolean;
  followUps: boolean;
  projects: boolean;
  programmes: boolean;
  services: boolean;
  drafts: boolean;
};
export type SecretaryActor = { id: string; isAdmin: boolean; can: SecretaryAccess };

export async function getSecretaryActor(): Promise<SecretaryActor | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !(await hasModuleAccess(id, 'ai-secretary'))) return null;
  const [letters, followUps, projects, programmes, services, drafts, isAdmin] = await Promise.all([
    hasModuleAccess(id, 'io-register'),
    hasModuleAccess(id, 'gov-follow-up'),
    hasModuleAccess(id, 'projects'),
    hasModuleAccess(id, 'daily-programme'),
    hasModuleAccess(id, 'operator'),
    hasModuleAccess(id, 'draft-letters'),
    isUserAdmin(id),
  ]);
  return { id, isAdmin, can: { letters, followUps, projects, programmes, services, drafts } };
}

export class SecretaryError extends Error {
  constructor(
    public readonly code:
      | 'not_found'
      | 'forbidden'
      | 'restricted'
      | 'nothing_to_read'
      | 'wrong_status'
      | 'own_approval',
  ) {
    super(code);
    this.name = 'SecretaryError';
  }
}

const STATUS: Record<string, number> = {
  not_found: 404,
  forbidden: 403,
  restricted: 403,
  own_approval: 403,
  nothing_to_read: 400,
  disabled: 503,
  not_configured: 503,
  limit_reached: 429,
  unavailable: 502,
  bad_reply: 502,
};

export function secretaryErrorResponse(error: unknown): NextResponse {
  if (error instanceof SecretaryError || error instanceof AiGatewayError) {
    return NextResponse.json({ error: error.code }, { status: STATUS[error.code] ?? 409 });
  }
  console.error('Secretary request failed', error);
  return NextResponse.json({ error: 'failed' }, { status: 500 });
}
