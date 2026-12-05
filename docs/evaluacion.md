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

No se escriben porcentajes de mejora antes de ejecutar el trabajo. Una vez
terminado, guardar el artefacto comparacion-rendimiento junto a la entrega.
El resumen del trabajo presenta los resultados, incluso si no alcanza la
mejora o empeora alguna latencia. La automatización falla si no observa la
reducción de transferencia que se plantea como hipótesis.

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
- Mejora y nueva medición: resumen y artefacto comparacion-rendimiento de CI.

Los escenarios con personas, decisiones reales del personal de mantenimiento
y despliegue institucional no se consideran acreditados mediante estas
pruebas sintéticas. La demostración y la sustentación deben explicar el
alcance medido, los compromisos y los límites que se conservan.
