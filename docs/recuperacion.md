# Recuperación del publicador y del consumidor

## Alcance

Este protocolo verifica interrupciones controladas de mensajería con cuatro
incidentes sintéticos. Es adicional a la entrega e idempotencia comprobadas
por `services:e2e`. No acredita por sí solo QA-02: ese escenario exige 120
reportes en dos minutos dentro de una ventana de estrés de 15 minutos,
disponibilidad de al menos 99,5% y recuperación tras la ráfaga.

La prueba actual mide cuánto tardan en aparecer todos los avisos de los
incidentes de prueba y en confirmarse sus publicaciones después de solicitar
el reinicio. Usa un objetivo de 30 segundos para estas dos interrupciones;
no afirma que sea la misma medición de estabilidad después de una ráfaga.

## Requisitos y ejecución

Docker Desktop activo, despliegue completo disponible, repositorio como
directorio actual y sin otra prueba o usuario generando carga simultáneamente.
El script admite solo una URL de entrada local y exactamente un consumidor.
No modifica ni elimina volúmenes, ni detiene PostgreSQL, el núcleo o NGINX.

```powershell
docker compose up --build -d --wait --wait-timeout 180
npm run recovery:e2e
```

| Fase | Estímulo y comprobación |
|---|---|
| Preparación | Siete servicios activos, núcleo disponible, sesión válida y un consumidor registrado |
| Broker detenido | Parar RabbitMQ; crear dos incidentes por NGINX; verificar dos eventos sin published_at en el outbox |
| Broker recuperado | Solicitar arranque; esperar un aviso por incidente y sus marcas de publicación; comprobar ambos incidentes en PostgreSQL |
| Consumidor detenido | Parar notificaciones; crear dos incidentes; esperar sus publicaciones; comprobar cola sin consumidores y mensajes pendientes |
| Consumidor recuperado | Solicitar arranque; esperar un aviso por incidente y confirmar ambos registros en PostgreSQL |

El reloj monotónico empieza justo antes de `docker compose start`. Incluye
el arranque del componente, la reconexión y la entrega hasta comprobar los
avisos y las marcas del productor. La persistencia de los incidentes se
comprueba después. El sondeo se realiza aproximadamente cada 250 ms, con
peticiones HTTP de hasta cinco segundos y una espera máxima de recuperación
de 60 segundos. Si se recupera entre 30 y 60 segundos, el informe conserva
ese tiempo y señala que no cumplió el objetivo; no lo redondea a un aprobado.

La consulta al servicio de avisos está autenticada y se limita a los 500 más
recientes. El protocolo usa los identificadores de los cuatro incidentes
recién creados, no un conteo total que pueda confundirse con datos anteriores.
La consulta al outbox es instrumentación del experimento; el servicio de
notificaciones mantiene su base independiente y no accede a las tablas del núcleo.

## Evidencia y límites

`reports/recovery.json` incluye fecha UTC, plataforma, contexto CI, objetivo,
tiempo por componente e identificadores de los incidentes. Solo con las
comprobaciones completas se informa cero reportes perdidos y cero avisos
duplicados. Ante un fallo, `passed` queda falso y el proceso termina con error.
Los resultados parciales permanecen disponibles. Las sesiones de prueba se
revocan al terminar y los incidentes sintéticos se conservan como evidencia.

Las señales Ctrl+C/SIGTERM solicitan interrumpir la prueba y restaurar el
componente detenido. Cerrar forzosamente PowerShell o apagar Docker puede
impedir la restauración. En ese caso ejecutar:

```powershell
docker compose start rabbitmq notifications
docker compose ps
```

No se simula pérdida del disco, reinicio del equipo, partición de red,
conmutación de base de datos ni caída del proceso en una instrucción exacta
entre persistencia y ACK. Las reentregas deliberadas del mismo eventId y su
efecto único se comprueban por separado con `services:e2e`.

## Automatización

El trabajo `integracion` ejecuta esta prueba después de seguridad,
concurrencia e idempotencia. Descarga el artefacto `resultados-integracion`
para conservar el JSON de esa ejecución. Los datos de CI y los del equipo
de presentación deben identificarse y compararse por separado.

Las pruebas del protocolo con dobles verifican restauración ante parada
parcial, fallo HTTP, entrega incompleta y fallo de reinicio. Estas pruebas
no ejecutan RabbitMQ; la evidencia real se obtiene ejecutando el comando
contra Docker. No se registran tiempos antes de esa ejecución.
