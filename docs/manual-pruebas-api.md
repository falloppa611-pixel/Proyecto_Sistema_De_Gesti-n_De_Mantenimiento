# Manual de Pruebas Funcionales y Contrato API — SGM

Este documento detalla los datos semilla disponibles en PostgreSQL y el flujo de verificación de los casos de uso (`CU-01` a `CU-04`) mediante la colección de Postman (`docs/postman/SGM.postman_collection.json`).

## 1. Catálogo de Usuarios Semilla (`users`)

| Código Institucional | Nombre Completo | Rol | Especialidad | Disponible | Propósito en pruebas |
|---|---|---|---|---|---|
| `EST-001` | Ana Torres | `estudiante` | — | — | Reportante válido (`CU-01`, `CU-02`). |
| `DOC-001` | Carlos Mendoza | `docente` | — | — | Reportante docente (`CU-01`, `CU-02`). |
| `PER-001` | Marta Jiménez | `personal` | — | — | Personal administrativo reportante. |
| `TEC-ELEC-01` | Jorge Ramírez | `tecnico` | `Electricidad` | `true` | Especialista libre para asignación automática (`CU-03`). |
| `TEC-CLIM-01` | Sofía Paredes | `tecnico` | `Climatización` | `true` | Especialista libre de climatización. |
| `TEC-HIG-01` | Luis Herrera | `tecnico` | `Higiene` | `false` | Especialista ocupado para validar cola `En espera` (`R-05`). |
| `TEC-INF-01` | Elena Vera | `tecnico` | `Infraestructura` | `true` | Especialista libre de infraestructura. |
| `ADM-001` | Roberto Salazar | `admin` | — | — | Perfil administrativo de supervisión. |

## 2. Catálogo de Categorías (`categories`)

| ID | Nombre de Categoría | Especialidad Requerida | Prioridad por Defecto |
|---|---|---|---|
| `1` | Falla eléctrica / Cortocircuito | `Electricidad` | `alta` |
| `2` | Iluminación defectuosa | `Electricidad` | `media` |
| `3` | Aire acondicionado no enfría | `Climatización` | `alta` |
| `4` | Fuga de agua en climatizador | `Climatización` | `critica` |
| `5` | Limpieza urgente de aula | `Higiene` | `media` |
| `6` | Desinfección de sanitarios | `Higiene` | `alta` |
| `7` | Daño en mobiliario o puertas | `Infraestructura` | `baja` |
| `8` | Filtración o daño estructural | `Infraestructura` | `critica` |

## 3. Secuencia de Ejecución en Postman (`01` a `12`)

1. **`GET /health` (`01 - Health`)**
   - **Respuesta esperada:** `200 OK` con `{"status": "ok"}`. Verifica que Express esté escuchando en el puerto `3000`.
2. **`POST /api/auth/validate` (`02 - Validar estudiante` y `03 - Validar docente`)**
   - **Payload de ejemplo:** `{"institutionalCode": "EST-001", "role": "estudiante"}`.
   - **Respuesta esperada:** `200 OK` con los datos del usuario. Si el código no existe devuelve `404 Not Found`; si el rol no coincide devuelve `401 Unauthorized`.
3. **`GET /api/catalog` (`04 - Catálogo`)**
   - **Respuesta esperada:** `200 OK` con el arreglo de las 8 categorías ordenadas por identificador.
4. **`POST /api/incidents` (`05 - Crear incidente de electricidad`)**
   - **Payload de ejemplo:**
     ```json
     {
       "reporterCode": "EST-001",
       "categoryId": 1,
       "location": "Edificio B - Aula 204",
       "description": "Chispazos en el tablero principal del aula",
       "severity": "media"
     }
     ```
   - **Comportamiento:** La regla `calculatePriority` eleva la prioridad a `alta` (prioridad base de la categoría `1`), asigna a `TEC-ELEC-01` y devuelve `201 Created` con estado `"Asignado"`.
5. **`POST /api/incidents` (`06 - Crear incidente de higiene`)**
   - **Comportamiento:** Al seleccionar una categoría de `Higiene` (`TEC-HIG-01` no disponible), crea el registro en estado `"En espera"`, `assignedSpecialistId: null` y emite notificación de espera (`R-05`).
6. **`GET /api/incidents` (`07` y `08 - Listar incidentes`)**
   - **Comportamiento:** Sin parámetros lista todos los incidentes; con `?specialistCode=TEC-ELEC-01` filtra estrictamente los incidentes de su especialidad o asignados a él (`R-03`).
7. **`PATCH /api/incidents/:id/status` (`09` y `10 - Actualizar estado`)**
   - **Validaciones:** Si un técnico ajeno intenta modificar el incidente devuelve `403 Forbidden`. Si el nuevo estado es `Pausado` o `Cancelado` sin el campo `justification`, devuelve `400 Bad Request`.
8. **`GET /api/incidents/:id/history` (`11 - Consultar historial`)**
   - **Respuesta esperada:** `200 OK` con la traza cronológica de transiciones registradas en `incident_history`.
9. **`GET /openapi.yaml` (`12 - Contrato OpenAPI`)**
   - **Respuesta esperada:** `200 OK` sirviendo la especificación OpenAPI 3.0.3 vigente.