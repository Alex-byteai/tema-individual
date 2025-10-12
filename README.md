# Demo: Sistema de Gestión Geoespacial (PostGIS + Node.js + Leaflet)

Aplicación de ejemplo para manejo de datos geoespaciales:
- Base de datos: PostgreSQL + PostGIS (en Docker)
- Backend: Node.js + Express (API REST)
- Frontend: HTML + Leaflet (mapa interactivo)

## Estructura del proyecto
```
.
├── docker-compose.yml
├── start.sh
├── database/
│   └── init.sql
├── backend/
│   ├── .env
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── config/
│   │   └── database.js
│   └── routes/
│       ├── lugares.js
│       └── zonas.js
└── frontend/
    └── index.html
```

## Requisitos
- Docker y Docker Compose
- Node.js 18+

## Puesta en marcha
1) Levantar la base de datos (PostGIS) con Docker Compose:
```
docker-compose up -d
```
Puertos: DB expuesta en `localhost:5433`.

2) Verificar PostGIS (opcional):
```
docker exec geospatial-db psql -U geouser -d geodata -c "SELECT PostGIS_Version();"
```

3) Instalar dependencias del backend y arrancar el servidor:
```
cd backend
npm install
npm start
```
Servidor API en `http://localhost:3002` y frontend en `http://localhost:3002/`.

También puedes usar el helper:
```
./start.sh
```

## Variables de entorno (`backend/.env`)
```
PORT=3002
DB_HOST=localhost
DB_PORT=5433
DB_NAME=geodata
DB_USER=geouser
DB_PASSWORD=geopass
ALLOWED_ORIGINS=http://localhost:3001,http://127.0.0.1:3002
```

## Endpoints principales
- Salud: `GET /api/health`
- Categorías: `GET /api/categorias`
- Estadísticas: `GET /api/estadisticas`
- Lugares (GeoJSON): `GET /api/lugares`
- Lugares cercanos: `GET /api/lugares/cercanos?lat=&lng=&radius=[&categoria=]`
- Lugares en zona: `GET /api/lugares/en-zona/:zonaId`
- Crear lugar: `POST /api/lugares`
- Actualizar lugar: `PUT /api/lugares/:id`
- Eliminar lugar: `DELETE /api/lugares/:id`
- Zonas (GeoJSON): `GET /api/zonas`
- Crear zona: `POST /api/zonas`

### Ejemplos rápidos (curl)
- Salud
```
curl http://localhost:3002/api/health
```
- Lugares (GeoJSON)
```
curl http://localhost:3002/api/lugares
```
- Cercanos (2 km desde Plaza Mayor)
```
curl "http://localhost:3002/api/lugares/cercanos?lat=-12.0464&lng=-77.0428&radius=2000"
```
- Crear lugar
```
curl -X POST http://localhost:3002/api/lugares \
  -H "Content-Type: application/json" \
  -d '{
    "nombre":"Punto de prueba",
    "categoria":"Café",
    "lat":-12.05,
    "lng":-77.04,
    "rating":4.2
  }'
```

## Frontend (Leaflet)
- Página: `frontend/index.html` (servida por el backend)
- Config: `API_URL = 'http://localhost:3002/api'`
- Funcionalidades: ver todos los lugares, buscar cercanos, agregar lugar, ver zonas, toasts y spinner.

## Base de datos (PostGIS)
- Script de init: `database/init.sql` crea tablas (`categorias`, `lugares`, `zonas_cobertura`), índices GiST, funciones (por ejemplo, `lugares_to_geojson()`), trigger `updated_at` y datos de ejemplo.

## Solución de problemas
- Base de datos no responde:
  - Ver logs: `docker logs geospatial-db`
  - Health: `pg_isready` está en `docker-compose.yml`
- Error de conexión desde backend: confirma `DB_PORT=5433` en `backend/.env`.
- CORS: restringir orígenes con `ALLOWED_ORIGINS` si es necesario.

## Licencia
MIT (o la que definas)
