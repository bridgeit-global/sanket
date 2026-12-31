import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/app/(auth)/auth';
import { getProjectTimeline } from '@/lib/correspondence/queries';
import { hasModuleAccess } from '@/lib/db/queries';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await hasModuleAccess(session.user.id, 'projects'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const canSeeRestricted = await hasModuleAccess(session.user.id, 'io-register');
    return NextResponse.json({ items: await getProjectTimeline(id, canSeeRestricted) });
  } catch (error) {
    console.error('Error loading project timeline:', error);
    return NextResponse.json({ error: 'Failed to load timeline' }, { status: 500 });
  }
}
