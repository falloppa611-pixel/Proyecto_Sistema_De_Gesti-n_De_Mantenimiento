import { parseIncidentEvent } from '../../../shared/domain/incident-events';
import type { OutboxStore, EventPublisher } from '../domain/publishing';
export class PublishOutboxService {
  constructor(private readonly store: OutboxStore, private readonly publisher: EventPublisher) {}
  async publishOnce(): Promise<boolean> {
    const claimed = await this.store.claimNext();
    if (!claimed) return false;
    try {
      const event = parseIncidentEvent(claimed.payload);
      if (event.eventId !== claimed.eventId) throw new Error('Outbox event id mismatch');
      await this.publisher.send(event);
      if (!await this.store.markPublished(claimed.eventId, claimed.leaseToken)) throw new Error('Outbox lease expired');
      return true;
    } catch (error) {
      await this.store.releaseFailure(claimed.eventId, claimed.leaseToken);
      throw error;
    }
  }
}
