const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

// GET /api/lugares - Obtener todos los lugares como GeoJSON
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT lugares_to_geojson() as geojson');
    res.json(result.rows[0].geojson);
  } catch (error) {
    console.error('Error al obtener lugares:', error);
    res.status(500).json({ error: 'Error al obtener lugares', details: error.message });
  }
});

// GET /api/lugares/cercanos - Buscar lugares cercanos a un punto
router.get('/cercanos', async (req, res) => {
  try {
    const { lat, lng, radius = 2000, categoria } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ error: 'Se requieren parámetros lat y lng' });
    }

    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    const radiusNum = parseFloat(radius);

    if (latNum < -90 || latNum > 90) return res.status(400).json({ error: 'Latitud fuera de rango' });
    if (lngNum < -180 || lngNum > 180) return res.status(400).json({ error: 'Longitud fuera de rango' });

    const punto = `ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography`;

    let query = `
      SELECT json_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(json_agg(features ORDER BY features->'properties'->>'distancia_m'), '[]'::json)
      ) AS geojson
      FROM (
        SELECT json_build_object(
          'type', 'Feature',
          'id', l.id,
          'geometry', ST_AsGeoJSON(l.ubicacion)::json,
          'properties', json_build_object(
            'nombre', l.nombre,
            'descripcion', l.descripcion,
            'categoria', c.nombre,
            'categoria_color', c.color,
            'direccion', l.direccion,
            'rating', l.rating,
            'telefono', l.telefono,
            'horario', l.horario,
            'distancia_m', ROUND(
              ST_Distance(l.ubicacion, ${punto})::numeric, 2
            )
          )
        ) AS features
        FROM lugares l
        LEFT JOIN categorias c ON l.categoria_id = c.id
        WHERE ST_DWithin(l.ubicacion, ${punto}, $3)
    `;

    const params = [latNum, lngNum, radiusNum];

    if (categoria) {
      query += ` AND c.nombre = $4`;
      params.push(categoria);
    }

    query += `
        ORDER BY ST_Distance(l.ubicacion, ${punto})
      ) AS subquery;
    `;

    const result = await pool.query(query, params);
    res.json(result.rows[0].geojson);
  } catch (error) {
    console.error('❌ Error en /lugares/cercanos:', error);
    res.status(500).json({ error: 'Error en búsqueda cercana', details: error.message });
  }
});



// POST /api/lugares - Crear nuevo lugar
router.post('/', async (req, res) => {
  try {
    const { nombre, descripcion, categoria, direccion, lat, lng, rating, telefono, horario } = req.body;

    if (!nombre || !lat || !lng) {
      return res.status(400).json({ 
        error: 'Se requieren nombre, lat y lng' 
      });
    }

    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);

    if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ error: 'Coordenadas inválidas' });
    }

    if (rating && (parseFloat(rating) < 0 || parseFloat(rating) > 5)) {
      return res.status(400).json({ error: 'Rating debe estar entre 0 y 5' });
    }

    const result = await pool.query(`
      INSERT INTO lugares (nombre, descripcion, categoria_id, direccion, ubicacion, rating, telefono, horario)
      VALUES ($1, $2, 
        (SELECT id FROM categorias WHERE nombre = $3), 
        $4, 
        ST_GeogFromText('POINT(' || $6 || ' ' || $5 || ')'),
        $7, $8, $9)
      RETURNING id, nombre, 
        ST_Y(ubicacion::geometry) as lat, 
        ST_X(ubicacion::geometry) as lng,
        rating
    `, [nombre, descripcion, categoria, direccion, latNum, lngNum, rating ? parseFloat(rating) : null, telefono, horario]);

    res.status(201).json({
      success: true,
      message: 'Lugar creado exitosamente',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error al crear lugar:', error);
    res.status(500).json({ error: 'Error al crear lugar', details: error.message });
  }
});

// GET /api/lugares/en-zona/:zonaId - Lugares dentro de una zona
router.get('/en-zona/:zonaId', async (req, res) => {
  try {
    const { zonaId } = req.params;

    if (!zonaId || isNaN(parseInt(zonaId))) {
      return res.status(400).json({ error: 'ID de zona inválido' });
    }

    const result = await pool.query(`
  SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(
      json_build_object(
        'type', 'Feature',
        'id', l.id,
        'geometry', ST_AsGeoJSON(l.ubicacion)::json,
        'properties', json_build_object(
          'nombre', l.nombre,
          'categoria', c.nombre,
          'categoria_color', c.color,
          'direccion', l.direccion,
          'rating', l.rating,
          'telefono', l.telefono,
          'horario', l.horario
        )
      )
    ), '[]'::json)
  ) as geojson
  FROM lugares l
  LEFT JOIN categorias c ON l.categoria_id = c.id
  WHERE ST_Within(
    l.ubicacion::geometry,
    (SELECT geometria::geometry FROM zonas_cobertura WHERE id = $1)
  )
`, [parseInt(zonaId)]);


    res.json(result.rows[0].geojson || { type: 'FeatureCollection', features: [] });
  } catch (error) {
    console.error('Error al buscar lugares en zona:', error);
    res.status(500).json({ error: 'Error al buscar lugares en zona', details: error.message });
  }
});

// GET /api/lugares/:id - Obtener lugar específico
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const result = await pool.query(`
      SELECT 
        l.id,
        l.nombre,
        l.descripcion,
        l.direccion,
        l.rating,
        l.telefono,
        l.horario,
        c.nombre as categoria,
        c.color as categoria_color,
        ST_Y(l.ubicacion::geometry) as lat,
        ST_X(l.ubicacion::geometry) as lng,
        ST_AsGeoJSON(l.ubicacion)::json as geometry
      FROM lugares l
      LEFT JOIN categorias c ON l.categoria_id = c.id
      WHERE l.id = $1
    `, [parseInt(id)]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Lugar no encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error al obtener lugar:', error);
    res.status(500).json({ error: 'Error al obtener lugar', details: error.message });
  }
});

// PUT /api/lugares/:id - Actualizar lugar
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, descripcion, categoria, direccion, lat, lng, rating, telefono, horario } = req.body;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    let updateFields = [];
    let values = [];
    let paramCount = 1;

    if (nombre) {
      updateFields.push(`nombre = $${paramCount++}`);
      values.push(nombre);
    }
    if (descripcion !== undefined) {
      updateFields.push(`descripcion = $${paramCount++}`);
      values.push(descripcion);
    }
    if (categoria) {
      updateFields.push(`categoria_id = (SELECT id FROM categorias WHERE nombre = $${paramCount++})`);
      values.push(categoria);
    }
    if (direccion !== undefined) {
      updateFields.push(`direccion = $${paramCount++}`);
      values.push(direccion);
    }
    if (lat && lng) {
      const latNum = parseFloat(lat);
      const lngNum = parseFloat(lng);
      if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        return res.status(400).json({ error: 'Coordenadas inválidas' });
      }
      updateFields.push(`ubicacion = ST_GeogFromText('POINT(' || $${paramCount++} || ' ' || $${paramCount++} || ')')`);
      values.push(lngNum, latNum);
    }
    if (rating !== undefined) {
      if (rating && (parseFloat(rating) < 0 || parseFloat(rating) > 5)) {
        return res.status(400).json({ error: 'Rating debe estar entre 0 y 5' });
      }
      updateFields.push(`rating = $${paramCount++}`);
      values.push(rating ? parseFloat(rating) : null);
    }
    if (telefono !== undefined) {
      updateFields.push(`telefono = $${paramCount++}`);
      values.push(telefono);
    }
    if (horario !== undefined) {
      updateFields.push(`horario = $${paramCount++}`);
      values.push(horario);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    values.push(parseInt(id));

    const query = `
      UPDATE lugares 
      SET ${updateFields.join(', ')}
      WHERE id = ${paramCount}
      RETURNING id, nombre
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Lugar no encontrado' });
    }

    res.json({
      success: true,
      message: 'Lugar actualizado exitosamente',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error al actualizar lugar:', error);
    res.status(500).json({ error: 'Error al actualizar lugar', details: error.message });
  }
});

// DELETE /api/lugares/:id - Eliminar lugar
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'ID inválido' });
    }
    
    const result = await pool.query(
      'DELETE FROM lugares WHERE id = $1 RETURNING id, nombre',
      [parseInt(id)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Lugar no encontrado' });
    }

    res.json({ 
      success: true,
      message: 'Lugar eliminado exitosamente',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error al eliminar lugar:', error);
    res.status(500).json({ error: 'Error al eliminar lugar', details: error.message });
  }
});

// GET /api/lugares/estadisticas/general - Estadísticas generales
router.get('/estadisticas/general', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_lugares,
        COUNT(DISTINCT categoria_id) as total_categorias,
        ROUND(AVG(rating)::numeric, 2) as rating_promedio,
        json_agg(
          json_build_object(
            'categoria', c.nombre,
            'cantidad', cat_count.cantidad,
            'color', c.color
          )
        ) as por_categoria
      FROM lugares l
      LEFT JOIN categorias c ON l.categoria_id = c.id
      CROSS JOIN (
        SELECT categoria_id, COUNT(*) as cantidad
        FROM lugares
        GROUP BY categoria_id
      ) cat_count
      WHERE cat_count.categoria_id = l.categoria_id
      GROUP BY l.id, c.nombre, c.color, cat_count.cantidad
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Error al obtener estadísticas:', error);
    res.status(500).json({ error: 'Error al obtener estadísticas', details: error.message });
  }
});

module.exports = router;