import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getInvitationActor, invitationErrorResponse } from '@/lib/invitations/access';
import { createInvitation, listInvitations } from '@/lib/invitations/service';

const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
/** Vercel refuses request bodies over 4.5 MB. */
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

export async function GET() {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return NextResponse.json({ ...(await listInvitations(actor.canOpenRegister)), isAdmin: actor.isAdmin });
  } catch (error) {
    return invitationErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getInvitationActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const form = await request.formData().catch(() => null);
    const files = (form?.getAll('files') ?? []).filter((item): item is File => item instanceof File);
    const parsed = z
      .object({
        text: z.string().trim().max(10_000),
        registerEntryId: z.string().uuid().nullable(),
      })
      .safeParse({
        text: form?.get('text') ?? '',
        registerEntryId: form?.get('registerEntryId') || null,
      });
    if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    if (files.length > 5 || files.some((file) => !TYPES.includes(file.type))) {
      return NextResponse.json({ error: 'file_type' }, { status: 400 });
    }
    if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) {
      return NextResponse.json({ error: 'file_size' }, { status: 400 });
    }
    const { text, registerEntryId } = parsed.data;
    const result = await createInvitation({
      actor,
      source: files.length > 0 ? 'card' : text ? 'text' : 'phone',
      text,
      registerEntryId,
      files: await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          contentType: file.type,
          body: Buffer.from(await file.arrayBuffer()),
        })),
      ),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return invitationErrorResponse(error);
  }
}
