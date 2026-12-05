import express from 'express';
import type { NotificationStore } from './domain/NotificationStore';
import type { IdentityResolver } from './adapters/CoreIdentityClient';
import type { AuthenticatedIdentity } from '../../src/shared/domain/identity';
import { ForbiddenError, NotFoundError, ValidationError } from '../../src/shared/domain/errors';
import { requiredUuid } from '../../src/shared/application/validation';
import { domainErrorHandler, internalErrorHandler } from '../../src/shared/adapters/http/errorHandler';
export function createNotificationApp(store: NotificationStore, identities: IdentityResolver, ready: () => Promise<boolean>) {
  const app = express();
  app.get('/health', (_request, response) => response.json({ status: 'ok', component: 'notifications' }));
  app.get('/ready', (_request, response) => {
    void ready().then(value => response.status(value ? 200 : 503).json({ status: value ? 'ready' : 'unavailable' }))
      .catch(() => response.status(503).json({ status: 'unavailable' }));
  });
  app.use('/api/notifications', (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    void identities.resolve(request.get('Authorization')).then(identity => { response.locals.identity = identity; next(); }).catch(next);
  });
  app.get('/api/notifications', (request, response, next) => {
    const actor = response.locals.identity as AuthenticatedIdentity;
    if (request.query.recipientId !== undefined && request.query.recipientId !== actor.id) {
      next(new ForbiddenError('Solo puedes consultar tus propias notificaciones.')); return;
    }
    let incidentId: string | undefined;
    try {
      if (request.query.incidentId !== undefined) incidentId = requiredUuid(request.query.incidentId, 'incidentId');
    } catch (error) { next(error); return; }
    let limit = 100;
    if (request.query.limit !== undefined) {
      const raw = request.query.limit;
      if (typeof raw !== 'string' || !/^\d{1,3}$/.test(raw) || Number(raw) < 1 || Number(raw) > 500) {
        next(new ValidationError('limit debe ser un entero entre 1 y 500.')); return;
      }
      limit = Number(raw);
    }
    const rows = incidentId !== undefined ? store.listForUser(actor.id, limit, incidentId)
      : request.query.limit !== undefined ? store.listForUser(actor.id, limit) : store.listForUser(actor.id);
    void rows.then(data => response.json({ data })).catch(next);
  });
  app.get('/api/notifications/diagnostics/:eventId', (request, response, next) => {
    const actor = response.locals.identity as AuthenticatedIdentity;
    if (actor.role !== 'admin') { next(new ForbiddenError('Diagnóstico reservado al administrador.')); return; }
    try {
      const id = requiredUuid(request.params.eventId, 'eventId');
      void store.diagnostic(id).then(data => {
        if (!data) next(new NotFoundError('Evento no encontrado.')); else response.json({ data });
      }).catch(next);
    } catch (error) { next(error); }
  });
  app.use(domainErrorHandler); app.use(internalErrorHandler);
  return app;
}
