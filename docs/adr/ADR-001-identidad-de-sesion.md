# Registro de decisión arquitectónica (ADR)

## ADR-001 · Resolver la identidad del solicitante mediante una sesión de servidor

- **Estado:** Propuesta
- **Fecha:** 2026-12-30
- **Responsables:** Equipo 1 del SGM
- **Iteración ADD relacionada:** [Iteración 1](../add/iteracion-1.md)
- **Módulos relacionados:** Usuarios y Autorización y seguimiento de incidentes.
- **Drivers relacionados:** QA-03, CU-01 y R-04.

## 1. Contexto

### Problema que requiere una decisión

En la versión base, CU-01 comprueba un código institucional y un rol. Al cambiar el estado, el cliente vuelve a indicar qué técnico actúa mediante `specialistCode`. La validación inicial y la actualización quedan desvinculadas. Si el código corresponde a otra persona, incluso una comparación correcta con el técnico asignado puede atribuir el cierre al actor equivocado.

### Drivers y restricciones

- **QA-03:** la decisión de acceso y la auditoría deben referirse al mismo usuario verificado.
- **CU-01 y R-04:** Usuarios debe seguir trabajando con la base institucional simulada.
- **Supuesto:** Usuarios puede comprobar la identidad de una cuenta de prueba antes de emitir la sesión. La comprobación actual de código y rol por sí sola no demuestra quién controla la cuenta. Diseñar el inicio de sesión queda fuera de esta iteración.

### Consecuencia de no decidir

Cada operación podría aceptar una identidad distinta. El equipo no podría demostrar que el autor del historial es quien realizó el cambio.

## 2. Alternativas consideradas

| Alternativa | Cómo funcionaría | Ventajas respecto a los drivers | Costos, riesgos o límites |
|---|---|---|---|
| A. Sesión mantenida en el servidor | Usuarios asocia una referencia opaca con la cuenta. En cada petición comprueba la vigencia y obtiene los atributos actuales del usuario. | Permite invalidar una sesión y aplicar cambios de rol en la siguiente solicitud. Conserva la base simulada de R-04. | Requiere almacenar sesiones, caducarlas y consultar Usuarios en cada operación. |
| B. Credencial firmada con atributos | Usuarios emite una credencial de duración limitada con identidad, rol y especialidad. El servicio verifica su validez localmente. | Vincula el actor a CU-01 y reduce las consultas a Usuarios. | Una especialidad desactualizada podría seguir vigente hasta el vencimiento. La revocación inmediata exige una consulta adicional o una lista de revocaciones. |

## 3. Decisión

**Se decide:** proponer la opción A. Usuarios expondrá `resolverActor(contexto)` y devolverá el identificador interno, rol y especialidad vigentes, o un resultado de sesión inválida. El servicio usará ese mismo actor para autorizar y registrar la operación.

**Justificación:** para el prototipo, consultar los datos simulados de Usuarios es un costo aceptable si evita conservar permisos después de un cambio de especialidad. La [política de acceso](ADR-002-permisos-por-incidente.md) recibirá los atributos resueltos. El contrato propuesto excluye `specialistCode` como selector de identidad.

## 4. Consecuencias

### Positivas

- CU-01 aporta una identidad común al listado, al historial y al cambio de estado. QA-03 puede contrastar el autor de cada registro con el actor de la sesión.

### Costos o consecuencias negativas

- Usuarios debe gestionar la vigencia de las sesiones. Los consumidores del contrato anterior tendrán que dejar de enviar el código del técnico.

### Riesgos y mitigaciones

| Riesgo | Mitigación / responsable |
|---|---|
| Una sesión conserva privilegios antiguos. | Usuarios consultará el rol y la especialidad vigentes en cada resolución y rechazará sesiones revocadas. |
| El inicio de sesión acepta una identidad declarada sin comprobarla. | El equipo de Usuarios verificará la titularidad de las cuentas simuladas. Hasta entonces, las pruebas con sesiones preparadas solo acreditarán la autorización posterior. |

## 5. Verificación y condiciones para revisar la decisión

- **Evidencia para comprobarla:** preparar dos sesiones simuladas, una por técnico. Repetir una actualización válida con sesión ausente, vencida y revocada. Probar también una solicitud con el código del otro técnico en el cuerpo.
- **Resultado esperado:** tres respuestas 401 por sesión inválida, una 400 por campo de identidad no admitido y cero cambios en esos cuatro casos. En el control válido, el autor registrado coincide con el titular de la sesión.
- **Se revisará esta ADR si:** la institución sustituye la base simulada por un proveedor de identidad o la consulta de sesión impide cumplir los tiempos definidos para las operaciones que la usan.

## 6. Trazabilidad y referencias

- **Drivers:** [QA-03](../contexto.md#escenarios-de-calidad), [CU-01](../contexto.md#casos-de-uso-primarios) y [R-04](../contexto.md#restricciones-y-reglas-conocidas).
- **Sección de la iteración ADD:** [paso 5.1, resolución de identidad](../add/iteracion-1.md#51-interfaz-y-colaboración).
- **Archivos afectados o previstos:** [ValidateUserService.ts](../../src/application/ValidateUserService.ts), [IncidentController.ts](../../src/presentation/IncidentController.ts) y [openapi.yaml](../openapi.yaml).
- **Fuentes consultadas:** Criterio 1, Parte 2 del SGM, pp. 2 y 4, y [flujo base de CU-01](../semana-5.md).
