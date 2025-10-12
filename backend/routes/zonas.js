const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

// GET /api/zonas - Obtener todas las zonas como GeoJSON
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT json_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(json_agg(
          json_build_object(
            'type', 'Feature',
            'id', id,
            'geometry', ST_AsGeoJSON(geometria)::json,
            'properties', json_build_object(
              'nombre', nombre,
              'tipo', tipo,
              'color', color,
              'descripcion', descripcion,
              'area_m2', ROUND(ST_Area(geometria)::numeric, 2),
              'area_km2', ROUND((ST_Area(geometria) / 1000000)::numeric, 4)
            )
          )
        ), '[]'::json)
      ) as geojson
      FROM zonas_cobertura
    `);

    res.json(result.rows[0].geojson || { type: 'FeatureCollection', features: [] });
  } catch (error) {
    console.error('Error al obtener zonas:', error);
    res.status(500).json({ error: 'Error al obtener zonas', details: error.message });
  }
});

// GET /api/zonas/:id - Obtener zona específica
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const result = await pool.query(`
      SELECT 
        id,
        nombre,
        tipo,
        color,
        descripcion,
        ROUND(ST_Area(geometria)::numeric, 2) as area_m2,
        ROUND((ST_Area(geometria) / 1000000)::numeric, 4) as area_km2,
        ST_AsGeoJSON(geometria)::json as geometry
      FROM zonas_cobertura
      WHERE id = $1
    `, [parseInt(id)]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Zona no encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error al obtener zona:', error);
    res.status(500).json({ error: 'Error al obtener zona', details: error.message });
  }
});

// POST /api/zonas - Crear nueva zona
router.post('/', async (req, res) => {
  try {
    const { nombre, tipo, coordinates, color, descripcion } = req.body;

    if (!nombre || !coordinates || !Array.isArray(coordinates) || coordinates.length < 3) {
      return res.status(400).json({ 
        error: 'Se requieren nombre y coordinates (mínimo 3 puntos)' 
      });
    }

    // Validar que el primer y último punto sean iguales (polígono cerrado)
    const firstPoint = coordinates[0];
    const lastPoint = coordinates[coordinates.length - 1];
    
    if (firstPoint[0] !== lastPoint[0] || firstPoint[1] !== lastPoint[1]) {
      coordinates.push(firstPoint); // Cerrar el polígono automáticamente
    }

    // Convertir array de coordenadas a formato WKT
    const wktCoords = coordinates.map(coord => `${coord[0]} ${coord[1]}`).join(', ');
    const wkt = `POLYGON((${wktCoords}))`;

    const result = await pool.query(`
      INSERT INTO zonas_cobertura (nombre, tipo, geometria, color, descripcion)
      VALUES ($1, $2, ST_GeogFromText($3), $4, $5)
      RETURNING id, nombre, 
        ROUND(ST_Area(geometria)::numeric, 2) as area_m2,
        ROUND((ST_Area(geometria) / 1000000)::numeric, 4) as area_km2
    `, [nombre, tipo, wkt, color || '#3388ff', descripcion]);

    res.status(201).json({
      success: true,
      message: 'Zona creada exitosamente',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error al crear zona:', error);
    res.status(500).json({ error: 'Error al crear zona', details: error.message });
  }
});

// DELETE /api/zonas/:id - Eliminar zona
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const result = await pool.query(
      'DELETE FROM zonas_cobertura WHERE id = $1 RETURNING id, nombre',
      [parseInt(id)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Zona no encontrada' });
    }

    res.json({
      success: true,
      message: 'Zona eliminada exitosamente',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error al eliminar zona:', error);
    res.status(500).json({ error: 'Error al eliminar zona', details: error.message });
  }
});

module.exports = router;