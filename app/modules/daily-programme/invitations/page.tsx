import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/app/(auth)/auth';
import { InvitationsModule } from '@/components/invitations/invitations-module';
import { TableSkeleton } from '@/components/module-skeleton';
import { canUseInvitations } from '@/lib/invitations/access';

export default async function InvitationsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  if (!(await canUseInvitations(session.user.id))) redirect('/unauthorized');

  return (
    <div className="container mx-auto min-w-0 max-w-5xl overflow-x-hidden px-3 py-4 sm:px-4 sm:py-8">
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <InvitationsModule />
      </Suspense>
    </div>
  );
}
