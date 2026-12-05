import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseIncidentEvent, type IncidentEvent } from '../../../src/shared/domain/incident-events';
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const valid = ajv.compile(JSON.parse(readFileSync(resolve('docs/events/incident-event.v1.schema.json'), 'utf8')));
export function decodeIncidentEvent(bytes: Buffer): IncidentEvent {
  if (bytes.length > 65536) throw new Error('Evento demasiado grande');
  const input: unknown = JSON.parse(bytes.toString('utf8'));
  if (!valid(input)) throw new Error('Contrato de evento no válido');
  return parseIncidentEvent(input);
}
