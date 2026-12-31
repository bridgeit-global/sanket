import { Suspense } from 'react';
import { auth } from '@/app/(auth)/auth';
import { redirect } from 'next/navigation';
import { LetterGeneration } from '@/components/letter-generation';
import { TableSkeleton } from '@/components/module-skeleton';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import { hasModuleAccess } from '@/lib/db/queries';
import { MODULE_KEYS } from '@/lib/module-constants';

export default async function DraftLettersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  const hasAccess = await hasModuleAccess(
    session.user.id,
    MODULE_KEYS.DRAFT_LETTERS,
  );
  if (!hasAccess) {
    redirect('/unauthorized');
  }

  const { letterId, edit, draftId } = await searchParams;
  const isAdmin = await isUserAdmin(session.user.id);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto min-w-0 max-w-7xl overflow-x-hidden px-3 py-4 sm:px-4 sm:py-8">
        <Suspense fallback={<TableSkeleton rows={8} />}>
          <LetterGeneration
            isAdmin={isAdmin}
            standalone
            clientOnly
            initialLetterId={letterId}
            initialEditLetter={edit === '1'}
            initialDraftId={draftId}
          />
        </Suspense>
      </div>
    </div>
  );
}