# Registro de decisión arquitectónica (ADR)

## ADR-002 · Aplicar una política común de permisos por incidente y operación

- **Estado:** Propuesta
- **Fecha:** 2026-12-30
- **Responsables:** Equipo 1 del SGM
- **Iteración ADD relacionada:** [Iteración 1](../add/iteracion-1.md)
- **Módulos relacionados:** Autorización y seguimiento de incidentes.
- **Drivers relacionados:** QA-03, R-03 y CU-04.

## 1. Contexto

### Problema que requiere una decisión

Dos técnicos de electricidad pueden consultar una falla eléctrica aunque solo uno tenga asignado el trabajo. Si ambos reciben permiso de escritura por compartir especialidad, el segundo podría terminar el caso del primero. En la versión base, el listado aplica un filtro opcional, el historial se busca por identificador y la actualización comprueba asignación y especialidad.

### Drivers y restricciones

- **QA-03:** bloquear todos los intentos sin permiso y evitar que una segunda ruta exponga información ajena.
- **R-03 y CU-04:** el acceso de lectura admite especialidad o asignación. El cambio de estado exige las dos condiciones.
- **Supuesto:** [Usuarios entrega un actor verificado](ADR-001-identidad-de-sesion.md) y las categorías identifican la especialidad del incidente. La decisión cubre las operaciones del perfil técnico.

### Consecuencia de no decidir

Una regla corregida en el listado podría seguir ausente en el historial. También se podría reutilizar por error el permiso de lectura al cerrar un reporte.

## 2. Alternativas consideradas

| Alternativa | Cómo funcionaría | Ventajas respecto a los drivers | Costos, riesgos o límites |
|---|---|---|---|
| A. Validar en cada controlador | Cada ruta comprueba los atributos del actor y solicita al repositorio los datos que necesita. | Permite adaptar los controles a cada ruta con pocos cambios iniciales. | Duplica R-03 y obliga a proteger por separado otros puntos de entrada. Una ruta nueva podría omitir la comprobación. |
| B. Política común en el módulo | El servicio obtiene de una política el filtro de lectura o la decisión de escritura. El repositorio aplica el filtro antes de devolver datos. | Expresa R-03 una vez y permite probar los permisos sin depender de HTTP. | Exige mantener equivalentes la evaluación individual y la consulta SQL del listado. |

## 3. Decisión

**Se decide:** proponer la opción B. La política deniega por defecto. Para el perfil técnico con sesión válida y especialidad configurada se aplicará esta matriz.

| Coincide la especialidad | Está asignado al actor | Listado e historial | Cambiar estado |
|---|---|---|---|
| Sí | Sí | Permitido | Permitido si la transición es válida |
| Sí | No | Permitido | Denegado |
| No | Sí | Permitido según R-03 | Denegado |
| No | No | Denegado | Denegado |

**Justificación:** el listado debe excluir los casos fuera del alcance y el historial individual debe aplicar el mismo criterio. La regla de escritura es más estricta porque cambia el resultado de CU-04. El costo de probar la equivalencia del filtro y de la política es menor que revisar reglas independientes en cada ruta.

## 4. Consecuencias

### Positivas

- Un caso omitido por falta de permiso en el listado tampoco se puede consultar directamente por su historial. La política deja explícitos los casos de solo lectura.

### Costos o consecuencias negativas

- Cada consulta individual necesita conocer la asignación y la especialidad antes de devolver datos. Se requiere adaptar el listado actual para que omitir un filtro del cliente nunca amplíe el alcance.

### Riesgos y mitigaciones

| Riesgo | Mitigación / responsable |
|---|---|
| El filtro SQL y la autorización individual devuelven resultados distintos. | El equipo de persistencia comparará los identificadores del listado con las decisiones de la matriz para los mismos casos. |
| Una reasignación ocurre después de autorizar. | El equipo de incidentes comprobará los datos vigentes al confirmar la escritura, conforme a [ADR-003](ADR-003-historial-atomico.md). |

## 5. Verificación y condiciones para revisar la decisión

- **Evidencia para comprobarla:** ejecutar los cuatro grupos de 25 intentos del [plan de verificación](../add/iteracion-1.md#6-verificación-del-driver-y-refinamiento). Comparar además listado e historial con las cuatro filas de la matriz, y ejecutar un cambio con el titular autorizado.
- **Resultado esperado:** 100 de 100 escrituras prohibidas reciben 403, sin transiciones nuevas. Las cuatro combinaciones de lectura coinciden con la matriz. El titular puede realizar una transición válida con respuesta 200.
- **Se revisará esta ADR si:** mantenimiento cambia la visibilidad de casos asignados fuera de especialidad, incorpora sustituciones temporales o se detecta una discrepancia entre el filtro y la matriz.

## 6. Trazabilidad y referencias

- **Drivers:** [QA-03](../contexto.md#escenarios-de-calidad), [R-03](../contexto.md#restricciones-y-reglas-conocidas) y [CU-04](../contexto.md#casos-de-uso-primarios).
- **Sección de la iteración ADD:** [paso 3, alcance de R-03](../add/iteracion-1.md#3-elemento-que-se-va-a-descomponer) y [paso 5.1, consultas y autorización](../add/iteracion-1.md#51-interfaz-y-colaboración).
- **Archivos afectados o previstos:** [ListIncidentsService.ts](../../src/application/ListIncidentsService.ts), [GetIncidentHistoryService.ts](../../src/application/GetIncidentHistoryService.ts) y [UpdateIncidentStatusService.ts](../../src/application/UpdateIncidentStatusService.ts).
- **Fuentes consultadas:** Criterio 1, Parte 2 del SGM, pp. 4 y 7, y [contrato HTTP de la versión base](../openapi.yaml).
