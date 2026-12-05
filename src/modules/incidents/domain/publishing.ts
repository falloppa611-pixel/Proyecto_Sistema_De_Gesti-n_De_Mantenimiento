import type { IncidentEvent } from '../../../shared/domain/incident-events';
export interface ClaimedEvent { eventId: string; leaseToken: string; payload: unknown }
export interface OutboxStore {
  claimNext(): Promise<ClaimedEvent | null>;
  markPublished(eventId: string, leaseToken: string): Promise<boolean>;
  releaseFailure(eventId: string, leaseToken: string): Promise<void>;
}
export interface EventPublisher { send(event: IncidentEvent): Promise<void> }
