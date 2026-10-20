export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface AuditRecord {
  id: string;
  tenantId: string | null;
  occurredAt: string;
  recordedAt: string;
  producer: string;
  action: string;
  category: string;
  outcome: AuditOutcome;
  actorType: string;
  actorId: string | null;
  impersonatorId: string | null;
  sessionId: string | null;
  targetType: string | null;
  targetId: string | null;
  correlationId: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
}
