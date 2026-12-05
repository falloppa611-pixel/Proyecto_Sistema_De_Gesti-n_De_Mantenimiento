# Evaluación experimental y mejora

## Evidencia completa de la versión base

Los informes se ejecutaron en Windows con Node 24.18.0, PostgreSQL real,
RabbitMQ y los siete contenedores. El generador k6 estaba en el mismo equipo
que el sistema. El commit de aplicación medido fue 7535b56; los resultados se
publicaron en 76cd87c, que no cambia la aplicación. Se usaron datos sintéticos.

| Medida | Carga QA-01 | Estrés QA-02 |
|---|---:|---:|
| Duración nominal | 10 minutos | 15 minutos |
| Ventana observada | 604,67 s | 901,31 s |
| Clientes virtuales configurados | 40 | Hasta 40; ritmo de un reporte/s durante dos minutos |
| Reportes aceptados/persistidos/publicados | 17.912 / 17.912 / 17.912 | 120 / 120 / 120 |
| Reportes En espera sin técnico | 0 | 120 |
| p95 registro HTTP | 19 ms | 39 ms |
| p99 registro HTTP | 38 ms | 1.039,48 ms |
| p95 hasta leer el aviso | 413 ms | 415,05 ms |
| p99 hasta leer el aviso | 783,89 ms | 1.324,62 ms |
| Errores de registro | 0% | 0% |
| Errores del ciclo hasta leer el aviso | Aproximadamente 0,095% | 0% |
| Disponibilidad conjunta por sondeo | 94% | 100% |
| Recuperación de estabilidad tras la ráfaga | No aplica | 2.034 ms |

Fuentes reproducibles: reports/performance/latest-load-baseline.json y
latest-stress-baseline.json, además de sus directorios originales con
k6-summary.json y observations.json. Las muestras originales permiten
revisar cada sondeo y los picos de CPU/memoria sin reemplazarlos por una media.

QA-01 cumple p95 <= 2,5 s, p99 < 3 s y error < 1% según el protocolo del
equipo. QA-02 cumple las verificaciones de los 120 registros, su estado,
disponibilidad observada >= 99,5% y recuperación <= 30 s. La contención de
escritura y el criterio exacto de estabilidad están en docs/rendimiento.md.

El 94% de sondeos correctos bajo carga de 40 clientes se conserva como
limitación: el aprobado de latencia de QA-01 no implica disponibilidad de
99,5% con cualquier patrón de carga. La prueba de estrés usa un ritmo y
ventana distintos. Tampoco se confunde una notificación que excede el plazo
de espera del cliente con pérdida demostrada del incidente: el conteo de
registros y publicaciones se comprobó por separado.

## Mejora seleccionada

La carga completa recibió aproximadamente 6,38 GB de datos en el generador
k6. En la versión base, cada consulta de avisos puede devolver hasta 500
filas propias para encontrar un solo incidente. Esto justifica estudiar el
costo de lectura y serialización; por sí solo no prueba la causa del 94%.

Se aprovecha el parámetro incidentId que ya envía el mismo cliente de carga.
La consulta añade `incident_id` junto al `recipient_id` de la sesión y usa un
índice compuesto de la base del servicio. No se cambia el contrato de eventos,
las transacciones del núcleo ni la deduplicación del consumidor. Las pruebas
verifican identificación, validación y que no pueda elegirse otro propietario.

El compromiso es un índice adicional con costo de almacenamiento y escritura.
La lectura normal sin filtro mantiene sus límites y autorización existentes.

## Nueva medición y alcance de la comparación

El trabajo comparacion de GitHub Actions ejecuta la base 76cd87c y la
candidata en el mismo servidor, con el mismo generador, 40 clientes y quince
segundos por versión. Produce comparison.json y comparison.md con medidas
reales. Su criterio principal es menor número de bytes recibidos por reporte
aceptado, manteniendo las verificaciones de cada medición. También registra
latencias, errores, CPU/memoria y disponibilidad observada de ambas fases.

La ejecución [47573894326](https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento/actions/runs/47573894326)
terminó aprobada el 5 de diciembre de 2026. Los informes y muestras originales se
conservan en [reports/performance/comparison-ci-2026-12-05](../reports/performance/comparison-ci-2026-12-05/),
con los informes, métricas de k6, observaciones y procedencia.
La versión candidata medida fue 856b372.

| Medida corta en el mismo servidor de GitHub | Antes | Después |
|---|---:|---:|
| Usuarios virtuales / duración por fase | 40 / 15 s | 40 / 15 s |
| Reportes aceptados, persistidos y publicados | 480 | 480 |
| Bytes recibidos por reporte aceptado | 59.252,65 | 2.051,18 |
| p95 registro HTTP | 232 ms | 238,05 ms |
| p99 registro HTTP | 265,21 ms | 261,21 ms |
| p95 hasta leer el aviso | 608,25 ms | 644 ms |
| p99 hasta leer el aviso | 671,05 ms | 689,21 ms |
| Errores de registro y ciclo completo | 0% | 0% |
| Disponibilidad observada | 100% | 100% |
| Pico de CPU del servicio de notificaciones | 33,35% | 29,45% |
| Pico de memoria del servicio de notificaciones | 109,80 MiB | 65,54 MiB |

El objetivo de menor transferencia se observó: **96,54% menos bytes por
reporte aceptado**. La memoria máxima muestreada del servicio de avisos
bajó aproximadamente 40,31%; no es una garantía de ahorro para toda carga.

No todas las latencias mejoraron: el p95 del ciclo completo aumentó de
608,25 a 644 ms y el p99 de 671,05 a 689,21 ms. Los dos casos permanecieron
por debajo de los límites en esta comparación corta. El p99 del registro
HTTP disminuyó ligeramente; el p95 aumentó. La conclusión respaldada es
menor transferencia y menores picos observados en el servicio de avisos,
no una mejora uniforme de todos los tiempos.

La fase anterior comenzó con cero incidentes y la siguiente con 480; no se
borraron los registros entre fases. La máquina y el generador se mantuvieron,
pero no se igualaron volumen de datos ni cachés. Las medidas de GitHub no
se comparan directamente con las cifras de Windows de las pruebas largas.

La comparación corta documenta una nueva medición de la mejora dentro de
un alcance exploratorio declarado. No sustituye los escenarios completos de
la base ni demuestra que la candidata mantenga todos sus resultados durante
diez o quince minutos. Los datos crecen, las cachés no se igualan y el
generador comparte recursos con los servicios. Estas son limitaciones del
experimento, no garantías de producción.

## Cierre de evidencias

- Seguridad: reports/security.json y su experimento reproducible.
- Concurrencia e integridad: reports/concurrency.json y control optimista.
- Mensajería e idempotencia: reports/services.json y contrato v1.
- Fallos controlados: reports/recovery.json y protocolo de recuperación.
- Carga, estrés y recursos: informes completos en reports/performance.
- Mejora y nueva medición: reports/performance/comparison-ci-2026-12-05,
  conservado desde el artefacto comparacion-rendimiento de la ejecución indicada.

Los escenarios con personas, decisiones reales del personal de mantenimiento
y despliegue institucional no se consideran acreditados mediante estas
pruebas sintéticas. La demostración y la sustentación deben explicar el
alcance medido, los compromisos y los límites que se conservan.
