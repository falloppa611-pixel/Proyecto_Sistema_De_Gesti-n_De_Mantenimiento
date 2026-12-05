# Distribución y entrega de eventos

Fecha: 2026-12-04. Incremento implementado; la ejecución real de integración
se registra mediante los informes generados, sin asumir sus resultados.

## Responsabilidad y despliegue

```mermaid
flowchart TD
  G["NGINX :3000"] --> C["Núcleo modular"]
  G --> N["Notificaciones :3001"]
  C --> D["PostgreSQL del núcleo"]
  P["Publicador outbox"] --> D
  P --> R["RabbitMQ"]
  R --> N
  N --> ND["PostgreSQL de notificaciones"]
  N -->|"Validar sesión HTTP"| C
```

| Componente | Propiedad y acceso |
|---|---|
| Núcleo | Usuarios, sesiones, catálogo, incidentes, historial, auditoría y outbox |
| Publicador | Lee y actualiza solo el outbox del núcleo; no es dueño de las reglas de incidentes |
| Notificaciones | Su base guarda avisos y metadatos de deduplicación; no consulta tablas del núcleo |
| NGINX | Enruta `/api/notifications` al servicio y las demás rutas al núcleo |
| RabbitMQ | Exchange topic `sgm.events`, cola durable `sgm.notifications.v1`, cola de errores `sgm.notifications.dead` |

Se extrae notificaciones porque su efecto admite consistencia eventual. Crear
y modificar incidentes mantiene la transacción y los invariantes en una base.
El costo son más procesos, contratos, reintentos y supervisión. La validación
HTTP de sesiones conserva revocación inmediata, a cambio de depender del
núcleo para leer avisos; ante un fallo se responde 503 sin conceder acceso.

## Entrega y duplicados

1. El núcleo guarda incidente e historial pertinente junto al evento en una
   sentencia atómica. No espera a RabbitMQ ni al consumidor.
2. El trabajador reclama una fila con `FOR UPDATE SKIP LOCKED` y una concesión
   de 15 segundos. Incrementa intentos; solo el token propietario puede marcarla.
3. Publica el mismo eventId con mensaje persistente y obligatorio. Espera la
   confirmación del broker; un mensaje devuelto sin ruta o un timeout de cinco
   segundos produce un reintento, no una marca de éxito.
4. El consumidor valida el JSON Schema v1 y aplica un UPSERT. La clave primaria
   event_id hace que cada reentrega incremente delivery_count sin duplicar el
   aviso ni modificar su contenido o propietario. Después confirma el ACK.
5. Un fallo de almacenamiento provoca reentrega y reconexión con pausa. Un
   contrato mal formado o versión desconocida se rechaza hacia la cola de errores.

Si el proceso muere después de publicar y antes de marcar la fila, puede
republicar. Si muere después de guardar y antes del ACK, RabbitMQ puede
reentregar. Ambas situaciones usan la misma clave. La garantía es entrega
al menos una vez con efecto idempotente en la base de avisos, no una transacción
distribuida ni un envío externo de correo. Las dos versiones del incidente se
muestran con su versión; no se exige llegada estrictamente ordenada.

Los contratos contienen identificadores, estado y versión, sin nombres ni
descripciones del reporte. El límite HTTP es de 100 avisos por defecto y 500
como máximo; la consulta siempre filtra el usuario de la sesión. El diagnóstico
de repetición es exclusivo del administrador.

## Arranque y datos

`docker compose up --build -d --wait --wait-timeout 180` arranca siete
contenedores: dos PostgreSQL, RabbitMQ, núcleo, publicador, notificaciones y
NGINX. El nombre de proyecto `sgm` conserva `sgm_postgres_data`; las dos bases
y RabbitMQ usan volúmenes persistentes. Cada servicio aplica sus migraciones
idempotentes bajo un bloqueo de migración. No se elimina ningún volumen para
actualizar este incremento. Detener el servidor Node de desarrollo antes de
arrancar el gateway que también usa el puerto 3000.

Los puertos publicados se limitan a loopback. Las credenciales del ejemplo
son públicas para datos sintéticos; esto no es un despliegue institucional.

## Verificación reproducible

```powershell
npm ci
npm test
npm run build
npm run architecture
docker compose up --build -d --wait --wait-timeout 180
npm run security:e2e
npm run concurrency:e2e
npm run services:e2e
```

El último script crea un incidente por NGINX, espera el aviso, publica dos
copias adicionales del evento, comprueba al menos tres entregas y un único
aviso, verifica permisos, envía una versión desconocida a la cola de errores,
cambia el estado y comprueba el segundo aviso y las marcas del productor.
Genera `reports/services.json` y termina con error si no se cumplen las condiciones.
Usa datos sintéticos; las sesiones se revocan al terminar. Conserva los
incidentes de prueba como evidencia, por lo que aumenta el volumen de datos.

CI tiene dos trabajos: `verificar` (pruebas de código, compilación y reglas)
y `integracion` (Docker real y los tres experimentos). Los JSON se conservan
como artefacto por 14 días. El informe de CI identifica plataforma y contexto;
no sustituye la medición en el equipo de presentación.

Las pruebas con dobles comprueban rutas de confirmación, rechazo, reconexión,
permisos y deduplicación lógica. La comprobación SQL complementaria usa un
motor PostgreSQL embebido y no demuestra concurrencia real entre conexiones.
La entrega real solo se da por verificada cuando el experimento con Docker
termina aprobado. Carga, percentiles, CPU/memoria, interrupciones y recuperación
quedan para el siguiente protocolo; no se asignan resultados sin medirlos.
