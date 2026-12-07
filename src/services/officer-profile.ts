/**
 * Builds the portal `Officer` from the Firebase user plus the `getOfficerProfile` callable result
 * (`officers/{uid}` in Firestore). Pure, so it is unit tested without Firebase.
 */
import type { Officer } from '@/services/auth';
import type { OfficerProfileDto } from '@/services/firebase/dto';

export type AuthUserInfo = { uid: string; email: string | null; displayName: string | null };

export function emailLocalPart(email: string | null | undefined): string {
  const at = email?.indexOf('@') ?? -1;
  return email && at > 0 ? email.slice(0, at) : (email ?? '');
}

export function toOfficer(user: AuthUserInfo, profile: OfficerProfileDto): Officer {
  const email = user.email ?? profile.email ?? '';
  const name = profile.name?.trim() || user.displayName?.trim() || emailLocalPart(email) || 'Officer';
  return {
    id: user.uid,
    name,
    email,
    username: email,
    desk: profile.desk?.trim() || '—',
    deskPrinter: profile.deskPrinter?.trim() || '—',
  };
}
