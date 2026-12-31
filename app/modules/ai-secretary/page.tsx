import { redirect } from 'next/navigation';
import { auth } from '@/app/(auth)/auth';
import { SecretaryModule } from '@/components/secretary/secretary-module';
import { hasModuleAccess } from '@/lib/db/queries';

export default async function SecretaryPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  if (!(await hasModuleAccess(session.user.id, 'ai-secretary'))) redirect('/unauthorized');

  return (
    <div className="container mx-auto min-w-0 max-w-5xl overflow-x-hidden px-3 py-4 pb-24 sm:px-4 sm:py-8 sm:pb-24">
      <SecretaryModule />
    </div>
  );
}
