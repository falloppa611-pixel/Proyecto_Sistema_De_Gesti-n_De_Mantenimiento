# ADD — Iteración 01: límites del monolito modular

Fecha: 2026-12-04
Estado: Reorganización, verificaciones estructurales e identidad implementadas;
seguridad con PostgreSQL real aprobada; experimento de concurrencia por ejecutar.

## 1. Entradas

El SGM dispone de flujos ejecutables, persistencia PostgreSQL,
contrato OpenAPI y 64 pruebas automatizadas aprobadas.

Decisiones relacionadas: ADR-0001, ADR-0002 y ADR-0003.

## 2. Objetivo y drivers priorizados

Priorizar QA-04: facilitar cambios sin modificar las reglas
centrales del sistema.

Preservar CU-01 a CU-04 y atender QA-03: impedir accesos
y modificaciones fuera de los permisos del usuario.

## 3. Elemento seleccionado

Descomponer la aplicación SGM, actualmente organizada
mediante carpetas generales por capas.

## 4. Responsabilidades propuestas

- Usuarios: identidad institucional, roles y especialidades.
- Catálogo: categorías, subcategorías y prioridades.
- Incidentes: registro, asignación, estados e historial.
- Notificaciones: creación y consulta de avisos internos.

## 5. Interfaces y dependencias

Cada módulo expondrá una interfaz pública.

Las reglas del dominio no importarán Express, PostgreSQL
ni RabbitMQ. Los adaptadores implementarán los puertos
de persistencia y mensajería.

La composición de dependencias quedará en el arranque.
Los módulos no accederán directamente a las tablas
propiedad de otro servicio.

## 6. Pasos de implementación

1. Reorganizar el código por responsabilidades.
2. Definir interfaces públicas y adaptar las importaciones.
3. Asociar los permisos con una identidad validada.
4. Añadir reglas automáticas de dependencias.
5. Demostrar la sustitución de un adaptador.
6. Actualizar la vista de módulos.

## 7. Verificación prevista

- Mantener los flujos funcionales existentes.
- Ejecutar pruebas y compilación.
- Detectar una importación prohibida con una prueba.
- Sustituir un adaptador sin modificar el dominio.
- Comprobar permisos de lectura y actualización.

## 8. Revisión inicial

La separación actual por capas facilita la migración,
pero todavía falta comprobar los límites entre módulos.

El código de usuario enviado en una petición no constituye
por sí solo una identidad autenticada. Este riesgo deberá
resolverse y probarse durante la implementación.

Las decisiones están documentadas; los resultados de esta
iteración se añadirán después de ejecutar las verificaciones.

## 9. Revisión del incremento modular

Se implementaron los módulos usuarios, catálogo e incidentes con dominio,
aplicación y adaptadores propios. Las dependencias entre módulos utilizan
interfaces públicas. Notificaciones continúa como confirmación en la respuesta;
su extracción corresponde al siguiente incremento distribuido.

Se añadió dependency-cruiser y se comprobó que rechaza importaciones de dominio
a persistencia y accesos a rutas privadas de otro módulo. Se incorporó un
adaptador alternativo de incidentes en memoria, seleccionable en la composición
sin modificar las reglas del dominio.

Resultados: 69 pruebas aprobadas, compilación correcta y 0 violaciones de
arquitectura en 37 archivos y 96 dependencias. La vista actual está en
`docs/views/modulos.md`.

Permanece abierto el riesgo de identidad descrito en la revisión inicial.
Los experimentos de rendimiento, concurrencia y fallos no se han ejecutado
en este incremento.


## 10. Revisión del incremento de identidad

Se incorporaron sesiones persistidas, caducidad, revocación y credenciales
scrypt para las cuentas sintéticas. Los puntos de entrada HTTP protegidos
utilizan una identidad validada por el servidor. Los permisos de incidentes
se centralizan en AuthorizedIncidentService.

Se corrigió el filtro de técnicos para exigir especialidad y asignación,
y se añadió el filtro de reportante. Los rechazos se auditan con la identidad
de sesión, sin confiar en el código enviado en el cuerpo.

Resultado de preparación: 81 pruebas aprobadas, compilación correcta y
0 violaciones de dependencias. La prueba HTTP incluye cien rechazos auditados.
La comprobación contra PostgreSQL real se ejecuta con npm run security:e2e;
no se da por realizada en este registro. Detalles: docs/seguridad.md y ADR-0004.


## 11. Revisión del incremento de versiones y outbox

Se implementó control optimista mediante expectedVersion. Un conflicto
responde 409 sin añadir historial ni evento. Las escrituras PostgreSQL
incluyen el evento pendiente en la misma sentencia que el reporte o su cambio.
El adaptador en memoria conserva el mismo contrato.

Resultado de preparación: 87 pruebas aprobadas, compilación correcta y
0 violaciones en 48 archivos y 132 dependencias. La prueba HTTP verifica
rechazo de versiones obsoletas. La comprobación multiconexión contra la API
y PostgreSQL real se ejecuta con npm run concurrency:e2e y genera evidencia;
no se registra todavía como realizada. RabbitMQ y el consumidor son el
siguiente incremento.


## 12. Incremento de distribución

Se extrae notificaciones y se mantiene la gestión transaccional en el núcleo.
El servicio es propietario de su PostgreSQL; resuelve la sesión por HTTP
mediante /api/auth/me y consume contratos de eventos versión 1. No accede a
tablas del núcleo. NGINX enruta /api/notifications al nuevo servicio.
Se implementan outbox con arrendamiento, confirmación del broker, entrega
al menos una vez y deduplicación por event_id. Las verificaciones de código
no demuestran por sí solas entrega con RabbitMQ ni disponibilidad bajo fallos.
El trabajo integracion de CI ejecuta el protocolo con componentes reales;
la carga y recuperación se medirán en otro experimento.
