# Carga, estrés y recursos: protocolo de medición

## Trazabilidad y alcance

La guía del proyecto, RdA3, pide experimentos de carga y fallos, latencia,
errores, recuperación, CPU/memoria, una mejora y una nueva medición. Las
duraciones y cantidades de este protocolo proceden de los escenarios
QA-01 y QA-02 del documento del equipo, no de una meta universal de k6.

Se conserva el generador k6 señalado como referencia en la guía. Se ejecuta
localmente en Docker, sin cuenta ni servicio de pago. El perfil `tools` añade
el contenedor temporal grafana/k6:1.5.0; los siete servicios del sistema
mantienen su despliegue. Este incremento incorpora instrumentación; no cambia
la lógica del negocio ni agrega una interfaz gráfica.

| Escenario | Estímulo | Criterios |
|---|---|---|
| QA-01 | 40 usuarios virtuales durante 600 segundos; cada uno crea un reporte, espera su aviso y hace una pausa de un segundo | p95 <= 2500 ms, p99 < 3000 ms y errores < 1%, tanto en el registro HTTP como en el ciclo hasta leer el aviso |
| QA-02 | 120 envíos, uno por segundo durante 120 segundos; observación total de 900 segundos | 120 aceptados y persistidos, todos En espera sin técnico; eventos publicados, ningún aviso de prueba ausente, disponibilidad observada >= 99,5% y recuperación <= 30 segundos |

Los 40 usuarios virtuales reutilizan tres cuentas sintéticas: estudiante,
docente y personal. Esto mide clientes concurrentes y no acredita 40 personas
reales o identidades diferentes. La espera activa de notificaciones consulta
cada 250 ms, hasta diez segundos, y añade carga de lectura explícita.

## Ejecutar en PowerShell

Mantener Docker Desktop y los siete servicios activos. Usar el repositorio
como directorio actual y ejecutar una sola medición a la vez. No ejecutar
los experimentos de recuperación o seguridad simultáneamente.

```powershell
npm test
npm run build
npm run load:smoke
```

La comprobación corta dura 15 segundos más preparación y cierre. Valida el
protocolo y sus umbrales, pero su informe marca `qualifiesAsFullScenario: false`.
El trabajo comparacion de CI ejecuta esta comprobación con la versión anterior
y con la candidata en el mismo servidor. Un CI verde no demuestra por sí solo
la prueba completa de diez minutos con la candidata.

Después, medir la versión actual sin modificar su código ni configuración:

```powershell
npm run load:e2e -- --label baseline
npm run stress:e2e -- --label baseline
```

El primer comando mide diez minutos y el segundo quince, además de la
preparación y cierre. La terminal muestra progreso aproximadamente cada
30 segundos. No cerrar Docker ni PowerShell mientras se ejecuta.

La primera medición puede descubrir un incumplimiento: se conserva el
resultado y no se cambia el umbral para aprobarlo. Se aplica una mejora
justificada por los datos, se reconstruyen los servicios afectados, se
repiten las mismas pruebas y se usa `--label improved` para distinguirlas.
El rótulo no demuestra que haya una mejora: eso se concluye al comparar los
resultados y las versiones. No se rellenan resultados antes de medir.

## Registro y notificación

`report_http_ms` mide desde que el cliente inicia POST /api/incidents hasta
recibir su respuesta. Incluye clasificación, asignación y escritura en el
núcleo. `report_e2e_ms` termina cuando el cliente encuentra exactamente un
aviso del incidente creado, versión 1. Incluye el outbox, broker, consumidor,
persistencia y lectura del aviso. La resolución del sondeo añade hasta unos
250 ms en condiciones normales. Las iteraciones fallidas también aportan
su duración; sus errores se informan por separado para evitar ocultarlos.

La petición de avisos incluye incidentId. En la versión inicial 63c68ee el
servicio devuelve hasta 500 avisos propios y el cliente busca el incidente
en esa lista. La mejora implementa ese filtro en SQL junto al usuario de sesión y crea
un índice compuesto en la base de notificaciones. El script y los parámetros
de carga se mantienen idénticos al comparar versiones.

Los contadores de k6 se contrastan con PostgreSQL usando un identificador de
ejecución único en la ubicación de cada reporte. Una diferencia entre
aceptados y persistidos falla la comprobación; también se verifica el mismo
número de eventos de creación publicados. No se mezclan los datos de otro
experimento. En QA-02 se exige que los 120 envíos reciban confirmación y
que existan los 120 registros del grupo, además de las entregas observadas
por cada cliente. No se reintentan POST fallidos creando reportes adicionales.

## Estrés y recuperación

Se selecciona una categoría cuya especialidad no tiene ningún técnico
disponible; si no existe, se detiene el experimento en lugar de alterar las
cuentas. En los segundos 30, 60 y 90 se toma un bloqueo SHARE de la tabla
incidents durante dos segundos. Esto introduce contención de escritura en
el escenario de base ralentizada. Cada bloqueo tiene límites de espera y
de ejecución, y se libera con COMMIT o ROLLBACK. No se cambian registros ni
se borran volúmenes para introducir el estímulo.

Durante los quince minutos se sondea una vez por segundo la preparación
del núcleo, el catálogo autenticado y la lectura autenticada de avisos. La
disponibilidad es la proporción de observaciones programadas en que las tres
respuestas son 200. Los intervalos sin observación por retraso del generador
se cuentan como fallidos. Es disponibilidad observada por sondeo, no una
medición continua ni un SLA de producción.

La estabilidad después de la ráfaga se define como tres observaciones
consecutivas correctas, cada una con duración <= 2500 ms. El tiempo se mide
desde el fin programado de los 120 segundos hasta completar la tercera.
Las muestras y su definición se conservan para no confundir esta medida con
el reinicio de RabbitMQ ensayado por recovery:e2e. El reloj comienza al
recibir el marcador de inicio de k6; el transporte de ese marcador introduce
una pequeña incertidumbre temporal entre procesos.

## Recursos y archivos

Cada cinco segundos, aproximadamente, docker stats obtiene CPU y memoria de
los siete contenedores del sistema. Un 100% de CPU representa un núcleo y
puede superarse. Los picos son máximos de las muestras, no picos continuos.
La memoria se convierte a MiB. Las muestras incompletas se descartan con
advertencia; se requiere cobertura de recursos para aprobar el protocolo.

El generador k6 y el observador Node no se suman al consumo de los servicios,
pero comparten el equipo y pueden afectar su capacidad. Se registran modelo
de CPU, memoria, recursos de Docker, commit, cambios locales detectados,
imágenes desplegadas y cantidades iniciales de incidentes/outbox. Los datos
crecen entre ejecuciones; esta diferencia debe declararse al comparar y
evita atribuir automáticamente cualquier cambio de latencia solo al código.

Cada ejecución crea un directorio propio en reports/performance:

- report.json: configuración, medidas, criterios y resultado real.
- k6-summary.json: métricas y umbrales agregados por k6.
- observations.json: sondeos de disponibilidad, CPU/memoria y bloqueos.
- k6.log: registros del generador para diagnosticar fallos.

También se actualiza latest-load-baseline.json o latest-stress-baseline.json
como copia de consulta rápida; los originales de ejecuciones previas se
conservan. Las pruebas cortas llevan el sufijo -smoke en esa copia. Los
incidentes sintéticos se conservan como evidencia; el experimento no los
borra ni afirma que el volumen permanezca igual después de probar.

Ctrl+C solicita detener la medición, eliminar su contenedor temporal y cerrar
las conexiones del observador. Los bloqueos de PostgreSQL se liberan al
cerrar la conexión, además de sus timeouts. Los siete servicios quedan activos.
Una ejecución interrumpida conserva evidencia parcial y no se aprueba.

## Evidencia de validación del protocolo

Las pruebas de cálculo comprueban duración, distinción de ejecución corta,
unidades de memoria, CPU superior a un núcleo, disponibilidad y recuperación.
El script k6 se comprobó con el binario oficial 1.5.0 frente a una API de
prueba; eso valida su ejecución y formato, no el rendimiento del SGM real.
Las cifras del sistema solo se obtienen ejecutándolo con Docker.

Referencias de las herramientas:

- https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-vus/
- https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/
- https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/


## Comparación en GitHub sin carga local

El trabajo comparacion conserva como base el commit
76cd87c8306fc751e190174761722bc17036039f, cuya lógica de avisos coincide con
la versión usada para las mediciones completas. En un único servidor Linux
crea otro checkout de esa versión, comprueba que scripts/k6/load.js sea
idéntico al candidato y ejecuta quince segundos con cada una, 40 usuarios
virtuales y las mismas versiones de herramientas. Detiene los contenedores
entre fases, conservando sus volúmenes; después reconstruye la candidata.

Se comparan versiones, máquina, configuración y resultados válidos. El
indicador principal es bytes recibidos divididos por reportes aceptados: así
no se presenta una caída del número de operaciones como ahorro. La hipótesis
es reducir los datos leídos y transferidos al consultar un incidente. El
resultado solo se aprueba si ambas ejecuciones cumplen los umbrales y se
observa menor transferencia por reporte. Latencias, CPU/memoria y disponibilidad
se muestran con sus valores reales, aunque no mejoren en la misma proporción.

Los datos crecen y la caché del sistema operativo no se iguala entre fases.
Es una comparación exploratoria corta, no una prueba de significancia ni una
revalidación de diez minutos de la versión nueva. Los informes completos
anteriores se conservan como evidencia de QA-01 y QA-02 de la versión base.

El paso Comparar y publicar el resumen añade una tabla a la página de la
ejecución. El artefacto comparacion-rendimiento conserva los dos informes,
sus muestras, comparison.json y comparison.md durante 14 días. Guardar una
copia junto a la entrega para conservar la comparación después de ese plazo.
La computadora del usuario solo aplica y sube el código; la carga se genera
en el servidor de GitHub, sin abrir Docker Desktop localmente.


La ejecución aprobada 47573894326 ya está conservada de forma permanente en
reports/performance/comparison-ci-2026-12-05. Incluye las medidas de las dos
fases y comparison.json/comparison.md sin reescribir los archivos originales.
provenance.json registra la ejecución, el artefacto y el hash del ZIP recibido.
Su conclusión y sus límites se desarrollan en docs/evaluacion.md.
