# Versiones, historial y eventos pendientes

## Contrato de actualización

Cada reporte tiene una versión entera positiva. El cliente obtiene `version`
al crear o consultar un reporte y la envía como `expectedVersion` al cambiar
el estado. El servidor comprueba identidad, permisos y transición.

Si otro cambio ya modificó esa versión, la API responde `409 CONFLICT`.
El cliente debe consultar el estado actual antes de decidir un nuevo cambio.
Una versión ausente o inválida responde 400.

## Atomicidad

PostgreSQL actualiza el reporte solamente si coinciden identificador,
versión esperada y estado anterior. Incrementa la versión una sola vez.
La misma sentencia contiene CTE de actualización, historial y outbox.

El historial y el evento se insertan mediante SELECT sobre las filas
efectivamente actualizadas. Si el control de versión no actualiza filas,
esas inserciones tampoco producen filas. Un fallo en cualquiera de las
escrituras revierte toda la sentencia.

La creación también guarda reporte y evento en una sentencia atómica.
El adaptador en memoria respeta el mismo comportamiento para sus colecciones.

## Outbox y contrato de evento

`event_outbox` conserva eventos de creación y cambio de estado. Cada fila
tiene identificador único, agregado, versión del agregado, contrato,
payload y campos de publicación/reintentos.

Hay una restricción única por reporte y versión. El contrato versión 1 está
en `docs/events/incident-event.v1.schema.json`. El payload contiene ids,
estado y versión, sin la descripción ni nombres del reportante.

La versión del reporte es distinta de `schemaVersion`: la primera cambia
con cada modificación; la segunda identifica el formato del mensaje.

Este incremento prepara los eventos pendientes. Todavía no incluye el
publicador RabbitMQ ni el consumidor; la entrega y la idempotencia del
consumidor se comprobarán en el incremento distribuido.

## Migración

Con Docker activo y la API detenida:

```powershell
docker compose exec -T db psql -U postgres -d arquitectura -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/003_versions_outbox.sql
```

Los reportes existentes comienzan con versión 1. La migración no reconstruye
eventos históricos. Los eventos se producen a partir de las nuevas escrituras.
El script puede ejecutarse nuevamente.

## Verificación de preparación

- 87 pruebas aprobadas en 17 archivos.
- Compilación correcta y 0 violaciones: 48 archivos y 132 dependencias.
- Prueba concurrente con el adaptador en memoria: un cambio aceptado,
  un conflicto, un historial y un evento de cambio.
- Prueba HTTP de versión antigua: 409 sin historial ni eventos adicionales.
- Validación de eventos y rechazo de contratos desconocidos o malformados.

También se verificaron las consultas y migraciones con un motor PostgreSQL
embebido de una conexión: creación, control de versión y rollback ante
fallos forzados de historial y outbox. Los payloads SQL cumplen el JSON Schema.
Esta comprobación complementaria no representa una prueba de concurrencia
entre conexiones contra el contenedor de PostgreSQL 16.

## Experimento con la API y PostgreSQL real

Mantener Docker y la API activos. En otra terminal ejecutar:

```powershell
npm run concurrency:e2e
```

El script crea un caso sintético y envía simultáneamente dos cambios con la
misma versión. Exige una respuesta 200 y otra 409, versión final 2, una entrada
de historial y dos eventos: creación y cambio aceptado. Comprueba además que
un reintento obsoleto no añade efectos.

El resultado real se genera en `reports/concurrency.json`. Este experimento
no se da por aprobado antes de ejecutarlo. Tampoco mide todavía las metas
de carga, latencia o disponibilidad de QA-01 y QA-02.

Referencia: https://www.postgresql.org/docs/16/transaction-iso.html
