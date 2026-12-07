# Arquitectura del Sistema de Gestión de Mantenimiento (SGM)

## Estilo arquitectónico
El SGM está implementado como un **monolito modular en 4 capas** con dirección de dependencias estrictamente descendente e inversión de dependencias en la capa de dominio.

Presentación (Express / HTTP)
│
▼
Aplicación (Servicios de Casos de Uso)
│
▼
Dominio (Entidades, Reglas de Negocio e Interfaces de Repositorio)
▲
│ (implementa contratos)
Persistencia (PostgreSQL / SQL Parametrizado)

## Responsabilidad por directorio (`src/`)

| Directorio / Archivo | Capa | Responsabilidad principal |
|---|---|---|
| `src/domain/` | Dominio | Define entidades (`User`, `Category`, `Incident`), errores de negocio (`DomainError`), interfaces de repositorio y reglas puras (`calculatePriority`, `canTransition`, `requiresJustification`). No depende de ningún framework externo. |
| `src/application/` | Aplicación | Orquesta los casos de uso (`CU-01` a `CU-04`), valida entradas y aplica controles de autorización (`R-03`) sobre interfaces abstractas. |
| `src/persistence/` | Persistencia | Implementa los contratos del dominio usando consultas SQL parametrizadas sobre PostgreSQL y transacciones atómicas mediante CTE para auditoría. |
| `src/presentation/` | Presentación | Expone rutas REST en Express, extrae parámetros HTTP y traduce errores de dominio a códigos estándar (`400`, `401`, `403`, `404`, `500`). |
| `src/app.ts` | Composición | Único punto de acoplamiento (*Composition Root*) donde se instancian los repositorios concretos y se inyectan en los servicios de aplicación. |
| `src/server.ts` | Arranque | Carga variables de entorno, inicializa el pool de conexiones a PostgreSQL y levanta el servidor HTTP. |

## Máquina de estados del incidente (`CU-04`)

- **Estados iniciales:** `Asignado` (cuando existe un especialista disponible de la especialidad) o `En espera` (cuando no hay especialistas disponibles, regla `R-05`).
- **Transiciones permitidas:**
  - `Asignado` / `En espera` $\rightarrow$ `En proceso`, `Pausado`, `Terminado`, `Cancelado`.
  - `En proceso` $\rightarrow$ `Pausado`, `Terminado`, `Cancelado`.
  - `Pausado` $\rightarrow$ `En proceso`, `Terminado`, `Cancelado`.
- **Estados terminales:** `Terminado` y `Cancelado` (no admiten transiciones posteriores).
- **Reglas de integridad:**
  - Solo el especialista asignado puede modificar el estado del incidente (`403 Forbidden` en caso contrario).
  - Los estados `Pausado` y `Cancelado` requieren obligatoriamente una justificación textual.
  - Toda transición registra el cambio de forma atómica en la tabla `incident_history`.