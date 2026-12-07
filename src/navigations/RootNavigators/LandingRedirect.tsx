import { Redirect } from 'expo-router';

import { useAuth } from '@/hooks/use-auth';
import { landingPath } from '@/utils/roles';

/** `/`: signed out → /login; signed in → the role's landing page (see `landingPath`). */
export function LandingRedirect() {
  const { status, session } = useAuth();
  if (status !== 'signed-in' || !session) return <Redirect href="/login" />;
  return <Redirect href={landingPath(session.roles)} />;
}
