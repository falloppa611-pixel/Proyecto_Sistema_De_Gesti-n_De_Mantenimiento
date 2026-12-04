# ADR-0004: Identidad validada mediante sesiones revocables

Fecha: 2026-12-04. Estado: Implementada; comprobación con PostgreSQL real
mediante experimento separado.

## Contexto y drivers

R-02, R-03 y QA-03 requieren controlar quién crea, consulta y modifica
incidentes. El código institucional enviado en una petición no demuestra
por sí solo quién realiza esa operación.

## Alternativas

1. Confiar en códigos institucionales del cuerpo o consulta: sencillo,
   pero permite suplantación y no establece una sesión.
2. Usar JWT: permite validación sin consultar una tabla de sesiones,
   pero añade gestión de claves y una estrategia para revocación inmediata.
3. Usar tokens opacos y sesiones persistidas: permite caducidad y revocación
   directa, a cambio de consultar la sesión en el almacenamiento.

## Decisión

Autenticar con código, rol y contraseña de una cuenta sintética. Guardar
contraseñas como hashes scrypt con sal aleatoria por cuenta. Emitir tokens
aleatorios de 32 bytes y guardar únicamente su digest SHA-256.

Consultar la sesión y el usuario vigente al recibir una petición protegida.
La identidad del servidor determina los permisos. Los códigos opcionales
del cuerpo deben coincidir con esa identidad.

Las sesiones caducan en dos horas y se revocan con logout. El reportante ve
sus propios reportes; el técnico ve y actualiza solo los asignados a él y
de su especialidad; el administrador puede consultar todos.

Guardar los rechazos 401/403 con fecha, usuario validado cuando exista,
método y ruta. No guardar tokens ni contraseñas en la auditoría.

## Consecuencias y límites

- Se requiere sesión en las rutas de catálogo e incidentes.
- La base de usuarios y sesiones participa en la disponibilidad de la API.
- Postman y los clientes deben enviar Authorization: Bearer.
- La migración 002 añade credenciales y tablas a instalaciones existentes.
- Las credenciales públicas de demostración son para datos sintéticos.
  Este trabajo no implementa una identidad institucional real.

## Verificación

Las pruebas HTTP comprueban caducidad, revocación, intentos de suplantación,
permisos sobre listados e historial y 100 cambios no autorizados bloqueados
y auditados, sin alterar el incidente.

Estas pruebas usan repositorios en memoria. `npm run security:e2e` comprueba
el flujo contra la API activa y PostgreSQL real y genera un resultado nuevo;
su aprobación requiere ejecutar ese experimento.

Referencia: https://nodejs.org/download/release/v24.21.0/docs/api/crypto.html
