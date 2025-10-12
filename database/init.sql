-- Habilitar PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;

-- Verificar instalación
SELECT PostGIS_Version();

-- Tabla de categorías
CREATE TABLE categorias (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) UNIQUE NOT NULL,
    icono VARCHAR(50),
    color VARCHAR(7)
);

-- Tabla principal de lugares
CREATE TABLE lugares (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL,
    descripcion TEXT,
    categoria_id INTEGER REFERENCES categorias(id),
    direccion VARCHAR(300),
    ubicacion GEOGRAPHY(POINT, 4326) NOT NULL,
    rating DECIMAL(2,1) CHECK (rating >= 0 AND rating <= 5),
    telefono VARCHAR(20),
    horario VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de zonas de cobertura
CREATE TABLE zonas_cobertura (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    tipo VARCHAR(50),
    geometria GEOGRAPHY(POLYGON, 4326) NOT NULL,
    color VARCHAR(7) DEFAULT '#3388ff',
    descripcion TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Índices espaciales
CREATE INDEX idx_lugares_ubicacion ON lugares USING GIST(ubicacion);
CREATE INDEX idx_zonas_geometria ON zonas_cobertura USING GIST(geometria);

-- Índices adicionales para mejorar performance
CREATE INDEX idx_lugares_categoria ON lugares(categoria_id);
CREATE INDEX idx_lugares_nombre ON lugares(nombre);
CREATE INDEX idx_lugares_rating ON lugares(rating);

-- Función: Obtener lugares como GeoJSON
CREATE OR REPLACE FUNCTION lugares_to_geojson()
RETURNS JSON AS $$
BEGIN
    RETURN json_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE((
            SELECT json_agg(
                json_build_object(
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
                        'horario', l.horario
                    )
                )
            )
            FROM lugares l
            LEFT JOIN categorias c ON l.categoria_id = c.id
        ), '[]'::json)
    );
END;
$$ LANGUAGE plpgsql;

-- Función: Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para lugares
CREATE TRIGGER update_lugares_updated_at
    BEFORE UPDATE ON lugares
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Insertar categorías
INSERT INTO categorias (nombre, icono, color) VALUES
('Restaurante', '🍽️', '#e74c3c'),
('Hospital', '🏥', '#3498db'),
('Parque', '🌳', '#2ecc71'),
('Escuela', '🎓', '#f39c12'),
('Banco', '🏦', '#9b59b6'),
('Supermercado', '🛒', '#1abc9c'),
('Farmacia', '💊', '#e67e22'),
('Gasolinera', '⛽', '#34495e'),
('Hotel', '🏨', '#16a085'),
('Café', '☕', '#d35400');

-- Insertar lugares de ejemplo (Lima, Perú)
INSERT INTO lugares (nombre, descripcion, categoria_id, direccion, ubicacion, rating, telefono, horario) VALUES
-- Restaurantes
('Central Restaurante', 'Restaurante de alta cocina peruana', 1, 'Av. Pedro de Osma 301, Barranco', 
 ST_GeogFromText('POINT(-77.0175 -12.1472)'), 4.8, '+51 1 242 8515', 'Mar-Sáb 12:45-15:00, 19:45-22:00'),

('La Rosa Náutica', 'Restaurante sobre el mar en Costa Verde', 1, 'Espigón 4, Circuito de Playas', 
 ST_GeogFromText('POINT(-77.0410 -12.1318)'), 4.5, '+51 1 445 0149', 'Lun-Dom 12:00-24:00'),

('Isolina Taberna', 'Comida criolla tradicional', 1, 'Av. San Martin 101, Barranco', 
 ST_GeogFromText('POINT(-77.0194 -12.1449)'), 4.6, '+51 1 247 5075', 'Mar-Dom 12:00-22:00'),

-- Hospitales
('Hospital Rebagliati', 'Hospital de EsSalud - Centro médico de referencia', 2, 'Av. Edgardo Rebagliati 490, Jesús María', 
 ST_GeogFromText('POINT(-77.0089 -12.0890)'), 4.2, '+51 1 265 4901', '24 horas'),

('Clínica Anglo Americana', 'Clínica privada de especialidades', 2, 'Av. Alfredo Salazar cdra. 3, San Isidro', 
 ST_GeogFromText('POINT(-77.0354 -12.0973)'), 4.5, '+51 1 616 8900', '24 horas'),

('Hospital Almenara', 'Hospital EsSalud especializado', 2, 'Av. Grau 800, La Victoria', 
 ST_GeogFromText('POINT(-77.0198 -12.0674)'), 4.0, '+51 1 324 2983', '24 horas'),

-- Parques
('Parque Kennedy', 'Parque principal de Miraflores con artesanías', 3, 'Av. Larco cuadra 12, Miraflores', 
 ST_GeogFromText('POINT(-77.0314 -12.1207)'), 4.7, NULL, '24 horas'),

('Parque del Amor', 'Parque romántico con vista al mar', 3, 'Malecón Cisneros, Miraflores', 
 ST_GeogFromText('POINT(-77.0335 -12.1312)'), 4.6, NULL, '24 horas'),

('Parque de la Reserva', 'Circuito Mágico del Agua', 3, 'Jr. Madre de Dios, Cercado de Lima', 
 ST_GeogFromText('POINT(-77.0337 -12.0707)'), 4.8, '+51 1 330 1021', 'Mié-Dom 15:00-22:30'),

-- Escuelas
('Colegio San Agustín', 'Institución educativa privada', 4, 'Jirón Cailloma 451, Cercado de Lima', 
 ST_GeogFromText('POINT(-77.0282 -12.0478)'), 4.3, '+51 1 426 6394', 'Lun-Vie 7:00-17:00'),

('Colegio Santa Úrsula', 'Colegio femenino católico', 4, 'Av. Santo Toribio 150, San Isidro', 
 ST_GeogFromText('POINT(-77.0372 -12.0962)'), 4.4, '+51 1 440 5912', 'Lun-Vie 7:30-16:30'),

-- Bancos
('BCP San Isidro', 'Banco de Crédito del Perú - Agencia principal', 5, 'Av. Rivera Navarrete 600, San Isidro', 
 ST_GeogFromText('POINT(-77.0354 -12.0934)'), 4.0, '+51 1 311 9898', 'Lun-Vie 9:00-18:00, Sáb 9:00-13:00'),

('Interbank Miraflores', 'Banco Interbank - Centro financiero', 5, 'Av. José Pardo 620, Miraflores', 
 ST_GeogFromText('POINT(-77.0292 -12.1182)'), 4.1, '+51 1 311 9000', 'Lun-Vie 9:00-18:00'),

-- Supermercados
('Wong Ovalo Gutiérrez', 'Supermercado premium', 6, 'Av. Santa Cruz 771, Miraflores', 
 ST_GeogFromText('POINT(-77.0320 -12.0985)'), 4.4, '+51 1 207 9000', 'Lun-Dom 8:00-23:00'),

('Plaza Vea San Isidro', 'Supermercado familiar', 6, 'Av. Aramburú 740, San Isidro', 
 ST_GeogFromText('POINT(-77.0389 -12.0876)'), 4.2, '+51 1 611 5100', 'Lun-Dom 7:00-23:00'),

-- Farmacias
('Inkafarma Miraflores', 'Cadena de farmacias 24h', 7, 'Av. Larco 1001, Miraflores', 
 ST_GeogFromText('POINT(-77.0312 -12.1195)'), 4.3, '+51 1 314 2020', '24 horas'),

('Mifarma San Isidro', 'Farmacia con delivery', 7, 'Av. Conquistadores 1088, San Isidro', 
 ST_GeogFromText('POINT(-77.0367 -12.0941)'), 4.2, '+51 1 615 5555', 'Lun-Dom 7:00-23:00'),

-- Cafés
('Café Café Barranco', 'Café con vista al mar', 10, 'Av. Grau 266, Barranco', 
 ST_GeogFromText('POINT(-77.0186 -12.1468)'), 4.5, '+51 1 247 5708', 'Lun-Dom 9:00-23:00'),

('Starbucks Larcomar', 'Café en centro comercial', 10, 'Malecón de la Reserva 610, Miraflores', 
 ST_GeogFromText('POINT(-77.0413 -12.1331)'), 4.3, '+51 1 625 4343', 'Lun-Dom 8:00-23:00'),

-- Hoteles
('Hotel B Barranco', 'Hotel boutique de lujo', 9, 'Jr. Sáenz Peña 204, Barranco', 
 ST_GeogFromText('POINT(-77.0163 -12.1451)'), 4.7, '+51 1 206 0800', '24 horas'),

('Miraflores Park Hotel', 'Hotel 5 estrellas con vista al mar', 9, 'Av. Malecón de la Reserva 1035, Miraflores', 
 ST_GeogFromText('POINT(-77.0348 -12.1283)'), 4.8, '+51 1 610 4000', '24 horas');

-- Insertar zona de cobertura ejemplo
INSERT INTO zonas_cobertura (nombre, tipo, geometria, color, descripcion) VALUES
('Miraflores Centro', 'comercial', 
 ST_GeogFromText('POLYGON((-77.0450 -12.1100, -77.0200 -12.1100, -77.0200 -12.1350, -77.0450 -12.1350, -77.0450 -12.1100))'),
 '#FF6B6B', 'Zona comercial principal de Miraflores'),

('San Isidro Financiero', 'financiero',
 ST_GeogFromText('POLYGON((-77.0450 -12.0850, -77.0250 -12.0850, -77.0250 -12.1050, -77.0450 -12.1050, -77.0450 -12.0850))'),
 '#4ECDC4', 'Distrito financiero de Lima'),

('Barranco Bohemio', 'cultural',
 ST_GeogFromText('POLYGON((-77.0250 -12.1400, -77.0100 -12.1400, -77.0100 -12.1550, -77.0250 -12.1550, -77.0250 -12.1400))'),
 '#95E1D3', 'Zona cultural y artística de Barranco');