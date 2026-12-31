import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/app/(auth)/auth';
import {
  LINK_KINDS,
  addEntryLink,
  addEntryProject,
  getEntryLinks,
  removeEntryLink,
  removeEntryProject,
  setEntryRestricted,
  suggestRelatedEntries,
} from '@/lib/correspondence/queries';
import {
  getProjectById,
  getRegisterEntryById,
  hasModuleAccess,
} from '@/lib/db/queries';

type Context = { params: Promise<{ id: string }> };

const uuid = z.string().uuid();
const changeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add_link'), entryId: uuid, kind: z.enum(LINK_KINDS) }),
  z.object({ action: z.literal('remove_link'), linkId: uuid }),
  z.object({ action: z.literal('add_project'), projectId: uuid }),
  z.object({ action: z.literal('remove_project'), projectId: uuid }),
  z.object({ action: z.literal('set_restricted'), restricted: z.boolean() }),
]);

async function authorise({ params }: Context) {
  const session = await auth();
  if (!session?.user) {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  if (!(await hasModuleAccess(session.user.id, 'io-register'))) {
    return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  const { id } = await params;
  const entry = uuid.safeParse(id).success ? await getRegisterEntryById(id) : null;
  if (!entry) {
    return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) };
  }
  return { entry, userId: session.user.id };
}

export async function GET(_request: Request, context: Context) {
  try {
    const access = await authorise(context);
    if ('response' in access) return access.response;
    const { entry } = access;
    const { links, projects } = await getEntryLinks(entry.id);
    const suggestions = await suggestRelatedEntries({
      subject: entry.subject,
      text: entry.subject,
      office: entry.fromTo,
      projectId: entry.projectId,
      matterId: entry.govFollowUpMatterId,
      excludeIds: [entry.id, ...links.map((link) => link.entry.id)],
      includeRestricted: true,
    });
    return NextResponse.json({
      restricted: entry.restricted,
      links,
      projects,
      suggestions,
    });
  } catch (error) {
    console.error('Error loading letter links:', error);
    return NextResponse.json({ error: 'Failed to load links' }, { status: 500 });
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const access = await authorise(context);
    if ('response' in access) return access.response;
    const { entry, userId } = access;
    const parsed = changeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }
    const change = parsed.data;
    switch (change.action) {
      case 'add_link':
        if (change.entryId === entry.id || !(await getRegisterEntryById(change.entryId))) {
          return NextResponse.json({ error: 'Letter not found' }, { status: 400 });
        }
        await addEntryLink({
          fromEntryId: entry.id,
          toEntryId: change.entryId,
          kind: change.kind,
          userId,
        });
        break;
      case 'remove_link':
        await removeEntryLink(entry.id, change.linkId);
        break;
      case 'add_project':
        if (!(await getProjectById(change.projectId))) {
          return NextResponse.json({ error: 'Project not found' }, { status: 400 });
        }
        await addEntryProject({ entryId: entry.id, projectId: change.projectId, userId });
        break;
      case 'remove_project':
        await removeEntryProject(entry.id, change.projectId);
        break;
      case 'set_restricted':
        await setEntryRestricted(entry.id, change.restricted);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error changing letter links:', error);
    return NextResponse.json({ error: 'Failed to save the change' }, { status: 500 });
  }
}
