/** The public page a card's QR opens: what anyone holding the card may see, without signing in. */
export type PublicPassStatus = 'valid' | 'expired' | 'revoked';

export type PublicPass = {
  id: string;
  fullName: string;
  associationName: string;
  businessType: string;
  /** `YYYY-MM-DD`. */
  expiryDate: string;
  /** Live status from the registry, not read from the card. */
  status: PublicPassStatus;
  /** JPEG data URI, or null without a photo. */
  photo: string | null;
};

export interface PublicPassService {
  /** The pass a card's token opens, or null when the code is not valid or was replaced. Rejects on any other problem. */
  open(token: string): Promise<PublicPass | null>;
}
