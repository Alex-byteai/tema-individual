const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'geodata',
  user: process.env.DB_USER || 'geouser',
  password: process.env.DB_PASSWORD || 'geopass',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('connect', () => {
  console.log('✓ Conectado a PostgreSQL con PostGIS');
});

pool.on('error', (err, client) => {
  console.error('Error inesperado en cliente PostgreSQL:', err);
});

// Función para verificar conexión y PostGIS
async function checkConnection() {
  try {
    const result = await pool.query('SELECT PostGIS_Version() as version');
    console.log('✓ PostGIS versión:', result.rows[0].version);
    return true;
  } catch (error) {
    console.error('✗ Error al conectar con la base de datos:', error.message);
    return false;
  }
}

module.exports = {
  pool,
  checkConnection
};