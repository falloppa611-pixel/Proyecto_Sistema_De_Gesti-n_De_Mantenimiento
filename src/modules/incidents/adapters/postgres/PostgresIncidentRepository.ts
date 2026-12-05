import { randomUUID } from 'node:crypto';
import { incidentEvent } from '../../domain/events';
import { Pool } from 'pg';
import {
  Incident,
  IncidentHistoryEntry,
  IncidentListFilter,
  IncidentStatus,
  Priority,
  Severity,
  UpdateIncidentStatusRecord,
} from '../../domain/incident';
import type { IncidentRepository } from '../../domain/IncidentRepository';

type IncidentRow = {
  id: string;
  version: number;
  reporter_id: string;
  reporter_code: string;
  reporter_name: string;
  location: string;
  category_id: number;
  category_name: string;
  category_subcategory: string;
  category_specialty: string;
  severity: Severity;
  priority: Priority;
  description: string;
  status: IncidentStatus;
  assigned_specialist_id: string | null;
  assigned_specialist_code: string | null;
  assigned_specialist_name: string | null;
  notification_message: string;
  created_at: Date;
  updated_at: Date;
};

type HistoryRow = {
  id: number;
  incident_id: string;
  changed_by: string;
  changed_by_code: string;
  changed_by_name: string;
  previous_status: IncidentStatus;
  new_status: IncidentStatus;
  justification: string | null;
  changed_at: Date;
};

const INCIDENT_SELECT = `
  SELECT
    i.id,
    i.version,
    i.reporter_id,
    r.institutional_code AS reporter_code,
    r.full_name AS reporter_name,
    i.location,
    i.category_id,
    c.name AS category_name,
    c.subcategory AS category_subcategory,
    c.specialty AS category_specialty,
    i.severity,
    i.priority,
    i.description,
    i.status,
    i.assigned_specialist_id,
    s.institutional_code AS assigned_specialist_code,
    s.full_name AS assigned_specialist_name,
    i.notification_message,
    i.created_at,
    i.updated_at
  FROM incidents i
  JOIN users r ON r.id = i.reporter_id
  JOIN categories c ON c.id = i.category_id
  LEFT JOIN users s ON s.id = i.assigned_specialist_id
`;

/**
 * Actualiza mediante versión esperada e inserta historial y outbox en una
 * sentencia. Un conflicto no produce historial ni evento. El CTE `recorded` se ejecuta aunque no se referencie en el SELECT
 * final, porque PostgreSQL ejecuta una vez los CTE que modifican datos.
 */
const UPDATE_STATUS_WITH_HISTORY = `
  WITH updated AS (
    UPDATE incidents
    SET status = $2, updated_at = NOW(), version = version + 1
    WHERE id = $1 AND version = $6 AND status = $4
    RETURNING *
  ), recorded AS (
    INSERT INTO incident_history (
      incident_id,
      changed_by,
      previous_status,
      new_status,
      justification
    )
    SELECT u.id, $3, $4, u.status, $5 FROM updated u
  ), queued AS (
    INSERT INTO event_outbox (event_id, event_type, aggregate_id, aggregate_version, schema_version, payload)
    SELECT $7::uuid, 'EstadoIncidenteActualizado', u.id, u.version, 1,
      jsonb_build_object(
        'eventId', $7::uuid,
        'type', 'EstadoIncidenteActualizado',
        'schemaVersion', 1,
        'occurredAt', u.updated_at,
        'data', jsonb_build_object(
          'incidentId', u.id,
          'reporterId', u.reporter_id,
          'assignedSpecialistId', u.assigned_specialist_id,
          'status', u.status,
          'incidentVersion', u.version
        )
      ) FROM updated u
  )
  SELECT
    u.id,
    u.version,
    u.reporter_id,
    r.institutional_code AS reporter_code,
    r.full_name AS reporter_name,
    u.location,
    u.category_id,
    c.name AS category_name,
    c.subcategory AS category_subcategory,
    c.specialty AS category_specialty,
    u.severity,
    u.priority,
    u.description,
    u.status,
    u.assigned_specialist_id,
    s.institutional_code AS assigned_specialist_code,
    s.full_name AS assigned_specialist_name,
    u.notification_message,
    u.created_at,
    u.updated_at
  FROM updated u
  JOIN users r ON r.id = u.reporter_id
  JOIN categories c ON c.id = u.category_id
  LEFT JOIN users s ON s.id = u.assigned_specialist_id
`;

export class PostgresIncidentRepository implements IncidentRepository {
  constructor(private readonly pool: Pool) {}

  async create(incident: Incident): Promise<Incident> {
    const event = incidentEvent(incident, randomUUID(), 'IncidenteCreado');
    await this.pool.query(
      `WITH created AS (INSERT INTO incidents (
         id,
         reporter_id,
         location,
         category_id,
         severity,
         priority,
         description,
         status,
         assigned_specialist_id,
         notification_message,
         created_at,
         updated_at,
         version
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, version
       ), queued AS (
         INSERT INTO event_outbox (event_id, event_type, aggregate_id, aggregate_version, schema_version, payload)
         SELECT $14::uuid, 'IncidenteCreado', c.id, c.version, 1, $15::jsonb FROM created c
       ) SELECT id FROM created`,
      [
        incident.id,
        incident.reporterId,
        incident.location,
        incident.categoryId,
        incident.severity,
        incident.priority,
        incident.description,
        incident.status,
        incident.assignedSpecialistId,
        incident.notificationMessage,
        incident.createdAt,
        incident.updatedAt,
        incident.version,
        event.eventId,
        JSON.stringify(event),
      ],
    );

    return incident;
  }

  async findById(id: string): Promise<Incident | null> {
    const result = await this.pool.query<IncidentRow>(
      `${INCIDENT_SELECT} WHERE i.id = $1`,
      [id],
    );
    return result.rows[0] ? this.toIncident(result.rows[0]) : null;
  }

  async findAll(filter?: IncidentListFilter): Promise<Incident[]> {
    const params: string[] = [];
    let whereClause = '';

    if (filter?.reporterId) {
      params.push(filter.reporterId);
      whereClause = 'WHERE i.reporter_id = $1';
    } else if (filter) {
      params.push(filter.specialty!, filter.specialistId!);
      whereClause = 'WHERE (c.specialty = $1 AND i.assigned_specialist_id = $2)';
    }

    const result = await this.pool.query<IncidentRow>(
      `${INCIDENT_SELECT}
       ${whereClause}
       ORDER BY i.created_at DESC, i.id DESC`,
      params,
    );
    return result.rows.map((row) => this.toIncident(row));
  }

  async updateStatus(record: UpdateIncidentStatusRecord): Promise<Incident | null> {
    const result = await this.pool.query<IncidentRow>(UPDATE_STATUS_WITH_HISTORY, [
      record.incidentId,
      record.newStatus,
      record.changedBy,
      record.previousStatus,
      record.justification,
      record.expectedVersion,
      randomUUID(),
    ]);
    return result.rows[0] ? this.toIncident(result.rows[0]) : null;
  }

  async findHistory(incidentId: string): Promise<IncidentHistoryEntry[]> {
    const result = await this.pool.query<HistoryRow>(
      `SELECT
         h.id,
         h.incident_id,
         h.changed_by,
         u.institutional_code AS changed_by_code,
         u.full_name AS changed_by_name,
         h.previous_status,
         h.new_status,
         h.justification,
         h.changed_at
       FROM incident_history h
       JOIN users u ON u.id = h.changed_by
       WHERE h.incident_id = $1
       ORDER BY h.changed_at ASC, h.id ASC`,
      [incidentId],
    );
    return result.rows.map((row) => this.toHistoryEntry(row));
  }

  private toIncident(row: IncidentRow): Incident {
    return {
      id: row.id,
      version: row.version,
      reporterId: row.reporter_id,
      reporterCode: row.reporter_code,
      reporterName: row.reporter_name,
      location: row.location,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categorySubcategory: row.category_subcategory,
      categorySpecialty: row.category_specialty,
      severity: row.severity,
      priority: row.priority,
      description: row.description,
      status: row.status,
      assignedSpecialistId: row.assigned_specialist_id,
      assignedSpecialistCode: row.assigned_specialist_code,
      assignedSpecialistName: row.assigned_specialist_name,
      notificationMessage: row.notification_message,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private toHistoryEntry(row: HistoryRow): IncidentHistoryEntry {
    return {
      id: row.id,
      incidentId: row.incident_id,
      changedById: row.changed_by,
      changedByCode: row.changed_by_code,
      changedByName: row.changed_by_name,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      justification: row.justification,
      changedAt: row.changed_at,
    };
  }
}
