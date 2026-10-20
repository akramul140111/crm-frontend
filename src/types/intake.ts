export interface IntakeKey {
  id: string;
  name: string;
  prefix: string;
  defaultSource: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreatedIntakeKey extends IntakeKey {
  apiKey: string;
  note: string;
}
