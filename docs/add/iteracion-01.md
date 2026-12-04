# ADD — Iteración 01: límites del monolito modular

Fecha: 2026-12-04
Estado: Diseño registrado; implementación y revisión pendientes.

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