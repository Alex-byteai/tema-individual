const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
require('dotenv').config();

const { pool, checkConnection } = require('./config/database');
const lugaresRoutes = require('./routes/lugares');
const zonasRoutes = require('./routes/zonas');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares de seguridad y optimización
app.use(helmet({
  contentSecurityPolicy: false, // Deshabilitado para permitir mapas
}));
app.use(compression());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir archivos estáticos
app.use(express.static(path.join(__dirname, '../frontend')));

// Logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Rutas de API
app.use('/api/lugares', lugaresRoutes);
app.use('/api/zonas', zonasRoutes);

// GET /api/health - Endpoint de salud
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT PostGIS_Version() as version, NOW() as timestamp');
    res.json({
      status: 'ok',
      database: 'connected',
      postgis_version: result.rows[0].version,
      timestamp: result.rows[0].timestamp,
      uptime: process.uptime()
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      error: error.message
    });
  }
});

// GET /api/categorias - Obtener todas las categorías
app.get('/api/categorias', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        c.id,
        c.nombre,
        c.icono,
        c.color,
        COUNT(l.id) as cantidad
      FROM categorias c
      LEFT JOIN lugares l ON c.id = l.categoria_id
      GROUP BY c.id, c.nombre, c.icono, c.color
      ORDER BY c.nombre
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error al obtener categorías:', error);
    res.status(500).json({ error: 'Error al obtener categorías', details: error.message });
  }
});

// GET /api/estadisticas - Estadísticas generales
app.get('/api/estadisticas', async (req, res) => {
  try {
    const statsQuery = `
      SELECT 
        (SELECT COUNT(*) FROM lugares) as total_lugares,
        (SELECT COUNT(*) FROM zonas_cobertura) as total_zonas,
        (SELECT COUNT(*) FROM categorias) as total_categorias,
        (SELECT ROUND(AVG(rating)::numeric, 2) FROM lugares WHERE rating IS NOT NULL) as rating_promedio
    `;

    const categoriasQuery = `
      SELECT 
        c.nombre,
        c.color,
        c.icono,
        COUNT(l.id) as cantidad
      FROM categorias c
      LEFT JOIN lugares l ON c.id = l.categoria_id
      GROUP BY c.id, c.nombre, c.color, c.icono
      ORDER BY cantidad DESC
    `;

    const [statsResult, categoriasResult] = await Promise.all([
      pool.query(statsQuery),
      pool.query(categoriasQuery)
    ]);

    res.json({
      general: statsResult.rows[0],
      por_categoria: categoriasResult.rows
    });
  } catch (error) {
    console.error('Error al obtener estadísticas:', error);
    res.status(500).json({ error: 'Error al obtener estadísticas', details: error.message });
  }
});

// Ruta principal - Servir frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error('Error no manejado:', err);
  res.status(500).json({ 
    error: 'Error interno del servidor',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Iniciar servidor
async function startServer() {
  try {
    // Verificar conexión a la base de datos
    const connected = await checkConnection();
    if (!connected) {
      console.error('✗ No se pudo conectar a la base de datos');
      process.exit(1);
    }

    app.listen(PORT, () => {
      console.log('═══════════════════════════════════════════════════════');
      console.log('✓ Servidor iniciado correctamente');
      console.log(`✓ Servidor corriendo en http://localhost:${PORT}`);
      console.log(`✓ API disponible en http://localhost:${PORT}/api`);
      console.log(`✓ Health check: http://localhost:${PORT}/api/health`);
      console.log('═══════════════════════════════════════════════════════');
    });
  } catch (error) {
    console.error('✗ Error al iniciar servidor:', error);
    process.exit(1);
  }
}

// Manejo de cierre graceful
process.on('SIGTERM', async () => {
  console.log('SIGTERM recibido, cerrando servidor...');
  await pool.end();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('\nSIGINT recibido, cerrando servidor...');
  await pool.end();
  process.exit(0);
});

startServer();