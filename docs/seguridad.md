# Identidad y permisos del prototipo SGM

## Flujo

El cliente envía código, rol y contraseña a `POST /api/auth/validate`.
El servidor comprueba las credenciales, crea una sesión persistida y entrega
un token aleatorio. Las operaciones protegidas reciben ese token en
`Authorization: Bearer <token>`.

El middleware recupera el usuario desde la sesión y su registro vigente.
`AuthorizedIncidentService` aplica los permisos antes de invocar los casos
de uso o consultar incidentes. Las funciones internas anteriores de creación,
listado e historial no son puntos de entrada HTTP independientes.

| Operación | Reportante | Técnico | Administrador |
|---|---|---|---|
| Crear reporte | Como usuario de su sesión | Como usuario de su sesión | Como usuario de su sesión |
| Listar | Solo propios | Asignados a él y de su especialidad | Todos |
| Consultar historial | Solo propios | Asignados a él y de su especialidad | Todos |
| Cambiar estado | Denegado | Asignados a él y de su especialidad | Denegado |

El administrador no adquiere permiso de cambio de estado por ver todos los
reportes. La política mantiene ese trabajo en el técnico asignado.

## Persistencia y migración

`db/init/002_auth_sessions.sql` añade `users.password_hash`, `auth_sessions`
y `security_audit`. Solo asigna la credencial de demostración a las siete
cuentas conocidas cuando todavía no tienen una credencial.

Para una instalación existente, con Docker activo y la API detenida:

```powershell
docker compose exec -T db psql -U postgres -d arquitectura -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/002_auth_sessions.sql
```

En un volumen nuevo, Docker ejecuta los scripts 001 y 002 en orden.
La contraseña pública de las cuentas sintéticas es `SgmDemo!2026`.
Las sales son distintas por cuenta y los tokens se guardan como digest.

## Auditoría

Los errores 401/403 pasan por un adaptador de auditoría antes de responder.
Se registran la identidad validada cuando exista, fecha, método y ruta.
No se utilizan el usuario afirmado por el cuerpo ni los parámetros de consulta
para atribuir el intento. Si la escritura de auditoría falla, la operación
continúa bloqueada y la API devuelve un error interno.

Las transiciones válidas conservan el historial existente. El control de
concurrencia utiliza expectedVersion; los conflictos responden 409 y no
generan historial ni eventos adicionales.

## Evidencia de preparación

- 87 pruebas aprobadas en 17 archivos.
- Compilación TypeScript correcta.
- 0 violaciones de arquitectura: 48 archivos y 132 dependencias.
- YAML y referencias internas del contrato OpenAPI válidos.
- Colección Postman actualizada con sesiones por rol.

La prueba HTTP de 100 rechazos usa repositorios en memoria; las pruebas
de consultas PostgreSQL usan un Pool simulado. Los siete hashes de la
migración se verifican con el mismo adaptador scrypt utilizado por la API.

## Experimento reproducible con PostgreSQL real

Mantener la API y Docker activos. En otra terminal ejecutar:

```powershell
npm run security:e2e
```

El script crea un incidente de prueba y comprueba:

1. Cien cambios no autorizados responden 403.
2. El estado y el historial no cambian con esos intentos.
3. PostgreSQL contiene los cien rechazos con usuario y fecha.
4. Cuatro transiciones autorizadas quedan registradas correctamente.

El resultado se escribe en `reports/security.json`. El archivo se genera
durante la ejecución; no se incluye un resultado inventado en el proyecto.
La prueba usa el adaptador predeterminado de incidentes `postgres`.

Este experimento no mide todavía la disponibilidad bajo fallos ni demuestra
los objetivos de latencia de QA-01. Esos escenarios tienen protocolos separados.


## Evidencia real del incremento de sesiones

El informe versionado `reports/security.json`, ejecutado el
2026-12-04T23:50:00.535Z, registra 100 respuestas 403, 100 rechazos auditados,
estado intacto y cuatro transiciones autorizadas auditadas contra PostgreSQL
real. Corresponde al incremento de sesiones anterior al versionado optimista.
El script actualizado sigue disponible para repetir la comprobación con
el contrato que ahora incluye expectedVersion.
