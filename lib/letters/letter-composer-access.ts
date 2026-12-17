import { hasModuleAccess } from '@/lib/db/queries';

export const LETTER_COMPOSER_MODULE_KEYS = [
  'letter-generation',
  'draft-letters',
] as const;

export function hasLetterComposerSessionAccess(
  modules: string[] | undefined,
): boolean {
  if (!modules?.length) return false;
  return LETTER_COMPOSER_MODULE_KEYS.some((key) => modules.includes(key));
}

/** Server-side: letter composer or outward register (reference peek). */
export async function hasLetterOrOutwardComposerAccess(
  userId: string,
): Promise<boolean> {
  const [letter, draftLetters, outward] = await Promise.all([
    hasModuleAccess(userId, 'letter-generation'),
    hasModuleAccess(userId, 'draft-letters'),
    hasModuleAccess(userId, 'outward'),
  ]);
  return letter || draftLetters || outward;
}

export async function hasLetterComposerModuleAccess(
  userId: string,
): Promise<boolean> {
  const [letter, draftLetters] = await Promise.all([
    hasModuleAccess(userId, 'letter-generation'),
    hasModuleAccess(userId, 'draft-letters'),
  ]);
  return letter || draftLetters;
}