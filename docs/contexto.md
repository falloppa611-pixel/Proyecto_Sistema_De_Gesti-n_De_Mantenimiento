# Contexto del sistema

## Problema

En las instituciones educativas se presentan daños o fallas en infraestructura, laboratorios, oficinas y aulas que retrasan las actividades académicas. Actualmente la gestión de reportes se realiza por canales informales, lo que genera pérdida de información, demoras en la atención y falta de visibilidad sobre el estado de cada incidente.

## Usuarios e interesados

| Interesado | Necesidad principal |
|---|---|
| Estudiantes, docentes y personal | Reportar una falla y recibir confirmación rápida dentro de la aplicación. |
| Especialistas o técnicos de mantenimiento | Recibir casos según su especialidad y actualizar su estado. |
| Administrador del sistema | Monitorear el flujo, gestionar usuarios/roles y configurar el catálogo de fallas. |
| Equipo de arquitectura y desarrollo | Diseñar, implementar y verificar el prototipo. |

## Objetivo

Optimizar el ciclo completo de los reportes de incidentes: validar al usuario institucional, registrar el reporte, clasificarlo, asignar automáticamente al especialista adecuado y permitir el seguimiento del estado hasta su cierre, con trazabilidad auditable.

## Alcance inicial

### Incluido

- Validación de usuarios pertenecientes a la institución mediante una base de datos simulada (por esto no se usan correos institucionales o contraseñas).
- Creación de reportes con ubicación, categoría, subcategoría, gravedad y descripción.
- Clasificación automática, cálculo de prioridad y asignación de un técnico disponible.
- Estado `En espera` cuando no hay un técnico disponible para la especialidad.
- Notificación interna dentro de la respuesta JSON.
- Actualización de estados por parte del técnico asignado: `En proceso`, `Pausado`, `Terminado` y `Cancelado`.
- Historial auditable con fecha, hora, usuario, estado anterior y estado nuevo.

### Fuera de alcance

- Integración con la base de datos institucional real.
- Gestión logística, inventario de almacén o presupuesto.
- Correos electrónicos, SMS o notificaciones externas.
- Interfaz gráfica completa, esta entrega se centra en la API y su contrato.

## Restricciones y reglas conocidas

| ID | Tipo | Enunciado |
|---|---|---|
| R-01 | Rendimiento | La confirmación del reporte debe mostrarse en menos de 3 segundos, sin esperar la confirmación del técnico. |
| R-02 | Negocio | Solo los usuarios institucionales validados pueden generar reportes. |
| R-03 | Negocio | Un técnico puede ver los incidentes de su especialidad o los que tenga asignados, pero solo puede actualizar los que estén asignados a él y correspondan a su especialidad. |
| R-04 | Técnica | La validación de usuarios usa una base de datos simulada. |
| R-05 | Alcance | Las notificaciones son internas, dentro de la aplicación. |
| R-06 | Supuesto | Las opciones estructuradas del formulario son suficientes para clasificar el incidente. |
| R-07 | Supuesto | Los técnicos revisan la plataforma y actualizan los incidentes asignados. |

## Casos de uso primarios

| ID | Nombre | Actor | Resultado esperado |
|---|---|---|---|
| CU-01 | Validar al usuario institucional | Estudiante, docente o personal | El usuario es aceptado o rechazado según la base simulada y su rol. |
| CU-02 | Crear y enviar un reporte | Usuario validado | El incidente queda registrado y se confirma la recepción. |
| CU-03 | Asignar especialista automáticamente | Sistema SGM | El incidente se clasifica y se asigna a un técnico disponible, o queda `En espera`. |
| CU-04 | Actualizar estado de resolución | Técnico asignado | El estado cambia y se registra en un historial. |

## Escenarios de calidad

| ID | Atributo | Necesidad |
|---|---|---|
| QA-01 | Rendimiento | Registrar, clasificar, asignar y notificar en menos de 3 segundos. |
| QA-02 | Disponibilidad | Seguir aceptando reportes durante picos de fallas simultáneas, sin perder registros. |
| QA-03 | Seguridad | Bloquear cambios de técnicos ajenos y auditar el 100% de las transiciones válidas. |
| QA-04 | Modificabilidad | Agregar categorías y especialidades sin modificar el código de asignación. |
| QA-05 | Usabilidad | Permitir reportar de forma rápida y clara desde móvil o computadora. |

## Preguntas por investigar

- Confirmar con el responsable de mantenimiento un catálogo definitivo de categorías y subcategorías para llenar en la base de datos.
- Validar los motivos de pausa y cancelación más frecuentes.
- Definir los parámetros de carga y concurrencia para las pruebas de rendimiento y estrés.
- Evaluar con usuarios representativos la claridad del formulario y el tiempo de registro.
- Definir la política para liberar o reasignar técnicos cuando terminan un incidente.

## Referencias

- Documento de la Parte 1 del equipo: identificación del contexto y drivers iniciales del SGM.
- Documento de la Parte 2 del equipo: escenarios de calidad, árbol de utilidad y priorización.
- Instructivo y rúbrica del Criterio 2 del RdA 1, Semana 5.
