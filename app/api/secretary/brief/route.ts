import { NextResponse } from 'next/server';
import { getSecretaryActor, secretaryErrorResponse } from '@/lib/secretary/access';
import { getBrief } from '@/lib/secretary/brief';

export async function GET() {
  try {
    const actor = await getSecretaryActor();
    if (!actor) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return NextResponse.json(await getBrief(actor));
  } catch (error) {
    return secretaryErrorResponse(error);
  }
}
