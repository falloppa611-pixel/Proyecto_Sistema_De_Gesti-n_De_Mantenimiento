# Comparación corta de rendimiento

Resultado: **Aprobado**.

Dos ejecuciones de 15 segundos y 40 usuarios virtuales.

| Medida | Antes | Después |
|---|---:|---:|
| Reportes aceptados | 480 | 480 |
| Bytes recibidos por reporte aceptado | 59252.65 | 2051.18 |
| p95 registro HTTP, ms | 232.00 | 238.05 |
| p99 registro HTTP, ms | 265.21 | 261.21 |
| p95 hasta leer el aviso, ms | 608.25 | 644.00 |
| p99 hasta leer el aviso, ms | 671.05 | 689.21 |
| Error de ciclo completo, % | 0.00 | 0.00 |
| Disponibilidad observada, % | 100.00 | 100.00 |

Reducción observada de bytes por reporte: **96.54%**.

Antes: 76cd87c8306fc751e190174761722bc17036039f. Después: 856b372e9b218087f7e6af46dfe68bff04a79899.

Dos ejecuciones cortas; no sustituyen ni repiten QA-01 y QA-02 completos.

## Picos de recursos muestreados

| Contenedor | CPU antes, % | CPU después, % | Memoria antes, MiB | Memoria después, MiB |
|---|---:|---:|---:|---:|
| sgm-core-1 | 43.60 | 19.75 | 54.57 | 53.99 |
| sgm-db | 19.31 | 22.43 | 52.38 | 47.01 |
| sgm-gateway-1 | 4.19 | 3.77 | 5.81 | 5.91 |
| sgm-notifications-1 | 33.35 | 29.45 | 109.80 | 65.54 |
| sgm-notifications-db-1 | 8.49 | 8.58 | 39.52 | 40.00 |
| sgm-publisher-1 | 6.95 | 6.36 | 19.48 | 20.82 |
| sgm-rabbitmq-1 | 4.58 | 4.99 | 109.60 | 107.60 |

CPU puede superar el 100% porque se cuenta por núcleo.

- Una ejecución corta por versión; no prueba significancia estadística ni el cumplimiento de diez minutos con la versión nueva.
- Los incidentes y avisos aumentan entre ejecuciones y no se elimina información para igualar el volumen.
- No se iguala la caché del sistema operativo entre ejecuciones; la comparación corta conserva esta limitación.
- Los bytes incluyen el tráfico de k6 de inicio de sesión, registro, sondeo de avisos y cierre; se normalizan por reportes aceptados.
- CPU y memoria son máximos de muestras y no garantizan el mismo orden de mejora que la transferencia.
