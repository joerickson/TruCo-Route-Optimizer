import { redirect } from 'next/navigation';
import { hasSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// The root layout renders the login form whenever there is no session, so this
// page only has to send already-signed-in visitors on their way.
export default async function LoginPage() {
  if (await hasSession()) redirect('/');
  return null;
}
