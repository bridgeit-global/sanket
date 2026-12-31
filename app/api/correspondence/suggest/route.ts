import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/app/(auth)/auth';
import { searchEntries, suggestRelatedEntries } from '@/lib/correspondence/queries';
import { hasModuleAccess } from '@/lib/db/queries';

const requestSchema = z.object({
  /** With a query this is a plain search, otherwise related letters. */
  query: z.string().trim().max(200).optional(),
  subject: z.string().max(1000).default(''),
  text: z.string().max(20_000).default(''),
  office: z.string().max(1000).default(''),
  projectId: z.string().uuid().nullable().default(null),
  excludeIds: z.array(z.string().uuid()).max(100).default([]),
  /** Leave out letters that may not be sent to AI. */
  forAi: z.boolean().default(false),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await hasModuleAccess(session.user.id, 'io-register'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }
    const { query, forAi, ...input } = parsed.data;
    const entries = query
      ? await searchEntries(query, !forAi)
      : await suggestRelatedEntries({ ...input, includeRestricted: !forAi });
    return NextResponse.json({ entries });
  } catch (error) {
    console.error('Error finding related letters:', error);
    return NextResponse.json({ error: 'Failed to find related letters' }, { status: 500 });
  }
}
