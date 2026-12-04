# ADR-0001: Evolucionar hacia un monolito modular hexagonal

Fecha: 2026-12-04
Estado: Aceptada para implementación incremental.

## Contexto

El SGM implementa sus flujos principales mediante capas de
presentación, aplicación, dominio y persistencia.

Necesitamos separar responsabilidades y permitir cambios de
infraestructura sin modificar las reglas del negocio.

Drivers relacionados: CU-01 a CU-04, QA-03 y QA-04.

## Alternativas

1. Mantener únicamente la separación general por capas.
   Es sencilla, pero no establece límites entre las distintas
   responsabilidades funcionales del sistema.

2. Organizar un monolito modular con puertos y adaptadores.
   Permite definir límites, probar las reglas por separado y
   sustituir componentes de infraestructura.

3. Distribuir todas las responsabilidades desde el inicio.
   Introduce comunicación por red y fallos parciales antes
   de comprobar los límites de los módulos.

## Decisión

Evolucionar primero hacia un monolito modular hexagonal.

Los módulos propuestos son usuarios, catálogo, incidentes
y notificaciones. Sus límites se verificarán durante la
implementación.

El dominio no dependerá de Express ni de PostgreSQL.
Los adaptadores implementarán contratos definidos hacia
el interior de la aplicación.

## Consecuencias

- Facilita probar las reglas y cambiar adaptadores.
- Requiere definir y comprobar las dependencias entre módulos.
- Mantiene inicialmente un despliegue conjunto.
- Prepara una posterior extracción justificada de servicios.

## Verificación prevista

- Ejecutar pruebas de las reglas del dominio.
- Automatizar la comprobación de dependencias.
- Sustituir un adaptador sin modificar el dominio.
- Documentar una vista de módulos coherente con el código.

La implementación y estas verificaciones se realizarán
en los siguientes incrementos.

## Evidencia del primer incremento

Se reorganizaron usuarios, catálogo e incidentes en `src/modules/`.
Cada uno dispone de dominio, aplicación y adaptadores, y expone su interfaz
pública mediante `index.ts`. Notificaciones sigue pendiente de extracción.

Las reglas de dependencia se ejecutan con `npm run architecture` y en CI.
La sustitución del adaptador de incidentes se demuestra mediante la opción
`INCIDENT_STORAGE=memory` y las pruebas de `tests/architecture/`.
La vista de módulos y los límites pendientes están en `docs/views/modulos.md`.
