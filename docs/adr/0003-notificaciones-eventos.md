# ADR-0003: Extraer notificaciones mediante eventos

Fecha: 2026-12-04
Estado: Aceptada para implementación incremental.

## Contexto

Actualmente el SGM devuelve una confirmación dentro de la
respuesta al crear un reporte.

La evolución distribuida incorporará notificaciones internas
persistentes. Una falla de este componente debe permitir
seguir registrando incidentes mientras la base principal
esté disponible.

Drivers relacionados: R-01, R-05, QA-01 y QA-02.

## Alternativas

1. Mantener las notificaciones dentro del mismo proceso.
   Simplifica la operación, pero comparte despliegue y fallos
   con la gestión de incidentes.

2. Invocar otro servicio mediante HTTP al crear el reporte.
   Separa el despliegue, pero esperar su respuesta introduce
   una dependencia de disponibilidad y latencia.

3. Publicar eventos mediante RabbitMQ.
   Desacopla el procesamiento, pero requiere manejar reintentos,
   mensajes repetidos y consistencia eventual.

## Decisión

Extraer primero el módulo de notificaciones como servicio.
Mantener usuarios, catálogo e incidentes en el núcleo modular.

El núcleo será propietario de usuarios, categorías, incidentes,
historial y eventos pendientes de publicación.

El servicio de notificaciones tendrá su propio almacenamiento
de notificaciones y eventos procesados. No consultará ni
modificará directamente las tablas del núcleo.

Al crear un incidente, guardar también un evento pendiente
en la misma transacción. Este mecanismo se denomina outbox.

Un publicador enviará el evento IncidenteCreado, versión 1,
a RabbitMQ y marcará su publicación después de recibir
confirmación del broker.

Usar una cola durable y mensajes persistentes.

El consumidor guardará la notificación y el identificador
del evento procesado en una transacción. Una restricción
única sobre ese identificador impedirá duplicados.

Confirmar la entrega después de completar la transacción.
Los mensajes inválidos irán a una cola de errores.
Los fallos transitorios tendrán reintentos controlados.

NGINX será el punto de entrada HTTP del despliegue local.

## Consecuencias

- Registrar un incidente no espera al consumidor.
- La notificación puede aparecer después de la confirmación.
- Los mensajes pueden entregarse más de una vez.
- Se añaden componentes que deben configurarse y supervisarse.
- La base principal conserva eventos pendientes durante
  una interrupción de RabbitMQ.

## Orden de migración

1. Definir el contrato versionado del evento.
2. Incorporar outbox y publicador en el núcleo.
3. Extraer el consumidor y su almacenamiento.
4. Integrar gateway y servicios con Docker Compose.
5. Ejecutar pruebas de entrega, repetición y recuperación.

## Verificación prevista

- Crear un reporte y comprobar su notificación.
- Entregar dos veces el mismo evento y obtener una notificación.
- Detener el consumidor, crear reportes y comprobar la
  recuperación al reiniciarlo.
- Interrumpir RabbitMQ y comprobar la posterior publicación
  de los eventos pendientes.

## Referencia

https://www.rabbitmq.com/docs/reliability

## Avance del productor

El outbox transaccional ya conserva IncidenteCreado y
EstadoIncidenteActualizado, con contrato schemaVersion 1. El contrato y el
protocolo de verificación están en docs/events y docs/concurrencia.md.
El incremento incorpora publicador con confirmación, consumidor y gateway.
La notificación y la deduplicación comparten una fila con event_id único: un
UPSERT incrementa el contador de entregas sin duplicar el efecto ni cambiar
su destinatario. El ACK se envía después de completar esta escritura.
El despliegue y las comprobaciones reproducibles están en docs/views/distribucion.md.
Los tiempos de recuperación y la carga todavía requieren medición real.

El protocolo automatizado de interrupciones controladas está en
docs/recuperacion.md y se ejecuta con npm run recovery:e2e. Sus resultados
se registran al ejecutarlo; no reemplaza la prueba formal de estrés QA-02.


## Mejora del costo de consulta

El cliente de la prueba consulta avisos hasta observar el incidente creado.
La versión base devuelve hasta 500 avisos propios aunque incluya incidentId.
Se implementa ese filtro sin reemplazar la condición de propietario de sesión
y se añade un índice por destinatario, incidente y orden temporal. El costo
es mantener otro índice en cada escritura y almacenamiento adicional. La
hipótesis de menor transferencia se verifica en el trabajo comparacion de CI;
los tiempos de diez minutos de la versión nueva no se presuponen aprobados.


La comparación corta aprobada de la candidata 856b372 observó 96,54% menos
bytes por reporte aceptado. El p95 de ciclo aumentó de 608,25 a 644 ms. Se
acepta el menor costo de transferencia sin afirmar una aceleración uniforme;
la evidencia y las limitaciones están en docs/evaluacion.md.
