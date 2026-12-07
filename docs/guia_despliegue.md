# Guía de Instalación, Ejecución y Pruebas — SGM

Esta guía describe los pasos necesarios para levantar el entorno de desarrollo local, ejecutar las pruebas automatizadas y resolver conflictos comunes de puertos en Windows/Linux.

## 1. Requisitos Previos

- **Node.js** v20 o superior y **npm**.
- **Docker Desktop** con soporte para **Docker Compose** v2.
- **Postman** (opcional, para ejecución manual de la colección HTTP).

## 2. Configuración de Variables de Entorno

1. Clonar el repositorio y ubicarse en la raíz del proyecto:
   - `git clone https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento.git`
   - `cd Proyecto_Sistema_De_Gesti-n_De_Mantenimiento`
2. Copiar la plantilla de entorno:
   - `cp .env.example .env`
3. **Nota sobre conflicto de puerto PostgreSQL (`5432` vs `5433`):**
   - Si el equipo anfitrión ya tiene una instancia local de PostgreSQL ocupando el puerto `5432`, editar `.env` y establecer `DB_PORT=5433` antes de levantar el contenedor.

## 3. Levantamiento de Base de Datos y Servidor API

1. Instalar dependencias de Node.js:
   - `npm install`
2. Iniciar el servicio de base de datos PostgreSQL en segundo plano:
   - `docker compose up -d db`
   - *(Si existía un volumen previo sin tablas inicializadas, ejecutar `docker compose down -v && docker compose up -d db` para forzar la ejecución limpia de `db/init/001_create_sgm.sql`).*
3. Iniciar el servidor API en modo desarrollo:
   - `npm run dev`
   - El servidor quedará disponible en `http://localhost:3000`.

## 4. Verificación Automatizada y Compilación

- **Ejecutar suite completa de pruebas unitarias e integración (Vitest):**
  - `npm test`
  - Valida 64 casos de prueba distribuidos en 11 archivos cubriendo reglas de dominio, servicios de aplicación y rutas HTTP.
- **Verificar compilación estricta de TypeScript:**
  - `npm run build`