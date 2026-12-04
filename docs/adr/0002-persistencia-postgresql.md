# ADR-0002: Persistencia con PostgreSQL y cambios atómicos

Fecha: 2026-12-04
Estado: Aceptada; control de concurrencia por implementar.

## Contexto

El SGM necesita conservar usuarios, categorías, incidentes
e historial después de reiniciar la aplicación.

Un cambio de estado debe quedar registrado junto con su
historial. Dos solicitudes simultáneas no deben sobrescribir
cambios sin detectar el conflicto.

Drivers relacionados: R-04, QA-01, QA-02 y QA-03.

## Alternativas

1. Guardar los datos únicamente en memoria.
   Facilita las pruebas, pero pierde la información al reiniciar.

2. Usar SQLite.
   Simplifica el despliegue local, pero se aparta de la tecnología
   de referencia y exige evaluar su comportamiento con escrituras
   concurrentes.

3. Usar PostgreSQL.
   Coincide con la tecnología de referencia y permite aplicar
   transacciones, restricciones y control de concurrencia.

## Decisión

Mantener PostgreSQL como almacenamiento del SGM y ejecutarlo
mediante Docker para facilitar su preparación.

Actualizar el estado y registrar su historial de forma atómica:
ambas operaciones deben completarse o ambas deben revertirse.

Incorporar una condición sobre el estado o la versión esperada
para detectar actualizaciones concurrentes. Si el registro
cambió, rechazar la operación e indicar el conflicto.

## Consecuencias

- Los datos sobreviven al reinicio de la aplicación.
- PostgreSQL debe estar disponible para operar.
- Las restricciones ayudan a mantener la integridad.
- Los clientes deben manejar los conflictos de actualización.
- Se requieren pruebas con PostgreSQL real, además de los dobles
  utilizados en las pruebas existentes.

## Estado de implementación

La persistencia y la actualización atómica con historial
ya existen.

La detección de conflictos concurrentes y su prueba de
integración se incorporarán en un siguiente incremento.

## Verificación prevista

- Reiniciar la aplicación y consultar un reporte existente.
- Comprobar que un fallo revierte tanto el cambio como el historial.
- Ejecutar dos actualizaciones con la misma versión esperada
  y comprobar que solo una se aplica.