import { describe, expect, it } from 'vitest';
import {
  calculatePriority,
  canTransition,
  isIncidentStatus,
  isSeverity,
  isTerminalStatus,
  isUpdatableIncidentStatus,
  requiresJustification,
} from '../../src/modules/incidents/domain/incident';

describe('Reglas de dominio del incidente', () => {
  it('calcula la prioridad final usando el mayor valor entre gravedad y categoría', () => {
    expect(calculatePriority('media', 'alta')).toBe('alta');
    expect(calculatePriority('critica', 'baja')).toBe('critica');
    expect(calculatePriority('baja', 'baja')).toBe('baja');
    expect(calculatePriority('alta', 'media')).toBe('alta');
  });

  it('exige justificación solo para Pausado y Cancelado', () => {
    expect(requiresJustification('Pausado')).toBe(true);
    expect(requiresJustification('Cancelado')).toBe(true);
    expect(requiresJustification('En proceso')).toBe(false);
    expect(requiresJustification('Terminado')).toBe(false);
  });

  it('identifica los estados terminales', () => {
    expect(isTerminalStatus('Terminado')).toBe(true);
    expect(isTerminalStatus('Cancelado')).toBe(true);
    expect(isTerminalStatus('En proceso')).toBe(false);
  });

  it('permite transiciones válidas y rechaza las inválidas', () => {
    expect(canTransition('Asignado', 'En proceso')).toBe(true);
    expect(canTransition('Asignado', 'Terminado')).toBe(true);
    expect(canTransition('En proceso', 'Pausado')).toBe(true);
    expect(canTransition('Pausado', 'En proceso')).toBe(true);
    expect(canTransition('En proceso', 'Terminado')).toBe(true);
    expect(canTransition('En proceso', 'En proceso')).toBe(false);
    expect(canTransition('Terminado', 'En proceso')).toBe(false);
    expect(canTransition('Cancelado', 'En proceso')).toBe(false);
  });

  it('valida los enums de gravedad, estado y estados actualizables', () => {
    expect(isSeverity('critica')).toBe(true);
    expect(isSeverity('urgente')).toBe(false);
    expect(isIncidentStatus('En espera')).toBe(true);
    expect(isIncidentStatus('Resuelto')).toBe(false);
    expect(isUpdatableIncidentStatus('En proceso')).toBe(true);
    expect(isUpdatableIncidentStatus('Asignado')).toBe(false);
  });
});
