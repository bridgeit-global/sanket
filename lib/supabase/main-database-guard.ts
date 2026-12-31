/** Project ref of the live eOffice database. An identifier, not a secret. */
export const MAIN_SUPABASE_REF = 'dzvothiirlbzozllokry';

/** Stop local commands from using the live database by accident. */
export function assertNotMainDatabase(
  env: Record<string, string | undefined>,
  command: string,
): void {
  if (env.ALLOW_MAIN_DATABASE === 'true') return;
  const targets = [env.SUPABASE_DB_URL, env.NEXT_PUBLIC_SUPABASE_URL];
  if (!targets.some((value) => value?.includes(MAIN_SUPABASE_REF))) return;
  throw new Error(
    `${command} is pointed at the live eOffice database. Use "pnpm dev:staging", ` +
      'or set ALLOW_MAIN_DATABASE=true if you really mean to use live data.',
  );
}
