# Vista de módulos — incremento modular

Fecha: 2026-12-04. Corresponde al código de este incremento, antes de extraer
el servicio de notificaciones.

```mermaid
flowchart TD
    Composition["Arranque y composición"] --> Incidents["Incidentes"]
    Composition --> Users["Usuarios"]
    Composition --> Catalog["Catálogo"]
    Incidents --> Users
    Incidents --> Catalog
    Incidents --> Shared["Tipos y validaciones compartidos"]
    Users --> Shared
    Catalog --> Shared
```

Las flechas entre módulos representan dependencias de código a través de
interfaces públicas. La composición puede importar adaptadores concretos.

| Módulo | Responsabilidad | Puerto de persistencia | Adaptadores actuales |
|---|---|---|---|
| Usuarios | Identidad, sesiones, auditoría, roles y especialidades | `UserRepository`, puertos de credenciales, sesiones y auditoría | PostgreSQL, scrypt, HTTP |
| Catálogo | Categorías, subcategorías y prioridad base | `CategoryRepository` | PostgreSQL, HTTP |
| Incidentes | Registro, asignación, estados e historial | `IncidentRepository` | PostgreSQL, memoria, HTTP |

Cada módulo contiene `domain/`, `application/` y `adapters/`. Su archivo
`index.ts` expone tipos y contratos, sin exportar implementaciones de
infraestructura. Las importaciones de otro módulo usan esa interfaz pública.
Los puertos están en el dominio del módulo propietario.

`src/shared/domain/priority.ts` contiene el vocabulario de prioridad usado por
catálogo e incidentes. De este modo, catálogo no depende de la implementación
de incidentes. El código compartido no importa módulos del negocio.

## Reglas automáticas

Ejecutar `npm run architecture`. `.dependency-cruiser.cjs` comprueba:

- Dominio sin dependencias de infraestructura ni de aplicación.
- Aplicación sin adaptadores ni frameworks externos.
- Dependencias entre módulos a través de sus interfaces públicas.
- Adaptadores HTTP sin acceso directo a adaptadores de persistencia.
- Persistencia sin dependencias de HTTP o aplicación.
- Ausencia de ciclos e importaciones sin resolver.

La comprobación incluye importaciones de tipos TypeScript. Las pruebas
`tests/architecture/dependencies.test.ts` introducen dos dependencias
prohibidas en proyectos temporales y verifican que la herramienta las rechaza.
También comprueban que un acceso por interfaz pública es válido.

GitHub Actions ejecuta las pruebas, compilación y reglas de arquitectura.
Para generar un grafo DOT: `npm run architecture:graph --silent > modulos.dot`.
Graphviz permite convertir ese archivo en una imagen cuando está instalado.

## Sustitución de adaptador

Por defecto, `INCIDENT_STORAGE=postgres`. Para la demostración puede elegirse
`INCIDENT_STORAGE=memory` en `.env` y reiniciar `npm run dev`.

Solo cambia el almacenamiento de incidentes e historial. Usuarios y catálogo
siguen usando PostgreSQL. Los incidentes creados con el adaptador de memoria
se pierden al reiniciar el proceso. Los datos existentes en PostgreSQL no se
migran ni se eliminan al cambiar de opción.

`createApp` selecciona el adaptador en el punto de composición. Los casos de
uso reciben el mismo puerto `IncidentRepository`; no se modifican sus reglas
de prioridad, asignación o transición.

`tests/architecture/adapter-substitution.test.ts` ejecuta creación, asignación,
actualización e historial con el adaptador de memoria. Una prueba HTTP verifica
que la selección de ese adaptador evita consultas a la tabla de incidentes.
Las pruebas PostgreSQL existentes utilizan un `Pool` simulado; no constituyen
todavía una prueba de integración contra PostgreSQL real.

## Resultado y límites actuales

- `npm test`: 87 pruebas aprobadas en 17 archivos.
- `npm run build`: compilación correcta.
- `npm run architecture`: sin violaciones, 48 archivos y 132 dependencias.

El incremento de identidad incorpora sesiones, permisos por usuario y auditoría
de rechazos. La comprobación de seguridad contra PostgreSQL real se ejecuta
por separado con `npm run security:e2e`; detalles en `docs/seguridad.md`.

El versionado y el outbox se describen en `docs/concurrencia.md`.
Quedan la extracción de notificaciones, mensajería,
gateway y los experimentos de carga y fallos. Las pruebas con dobles no
acreditan por sí solas las metas cuantitativas de los escenarios de calidad.
