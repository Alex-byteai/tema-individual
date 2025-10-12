echo "╔═══════════════════════════════════════════════════════════╗"
echo "║     Sistema de Gestión Geoespacial - PostGIS Demo         ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' 

# Función para imprimir mensajes
print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Verificar si Docker está instalado
if ! command -v docker &> /dev/null; then
    print_error "Docker no está instalado"
    echo ""
    echo "Por favor instala Docker desde: https://www.docker.com/products/docker-desktop"
    exit 1
fi

print_success "Docker está instalado"

# Verificar si Docker Compose está instalado
if ! command -v docker-compose &> /dev/null; then
    print_error "Docker Compose no está instalado"
    exit 1
fi

print_success "Docker Compose está instalado"

# Verificar si Node.js está instalado
if ! command -v node &> /dev/null; then
    print_error "Node.js no está instalado"
    echo ""
    echo "Por favor instala Node.js desde: https://nodejs.org/"
    exit 1
fi

print_success "Node.js $(node --version) está instalado"

echo ""
print_info "Iniciando contenedor de PostgreSQL + PostGIS..."

# Iniciar Docker Compose
docker-compose up -d

if [ $? -ne 0 ]; then
    print_error "Error al iniciar Docker Compose"
    exit 1
fi

print_success "Contenedor de PostgreSQL iniciado"

# Esperar a que PostgreSQL esté listo
print_info "Esperando a que PostgreSQL esté listo (esto puede tomar 15-30 segundos)..."
sleep 15

# Verificar conexión a PostgreSQL
for i in {1..10}; do
    if docker exec geospatial-db pg_isready -U geouser -d geodata &> /dev/null; then
        print_success "PostgreSQL está listo"
        break
    fi
    
    if [ $i -eq 10 ]; then
        print_error "PostgreSQL no responde después de 30 segundos"
        print_info "Ver logs con: docker logs geospatial-db"
        exit 1
    fi
    
    echo -n "."
    sleep 3
done

echo ""

# Verificar PostGIS
print_info "Verificando instalación de PostGIS..."
POSTGIS_VERSION=$(docker exec geospatial-db psql -U geouser -d geodata -t -c "SELECT PostGIS_Version();" 2>/dev/null | xargs)

if [ -z "$POSTGIS_VERSION" ]; then
    print_error "PostGIS no está instalado correctamente"
    exit 1
fi

print_success "PostGIS está funcionando: $POSTGIS_VERSION"

# Instalar dependencias de Node.js
echo ""
print_info "Instalando dependencias de Node.js..."
cd backend

if [ ! -d "node_modules" ]; then
    npm install
    if [ $? -ne 0 ]; then
        print_error "Error al instalar dependencias"
        exit 1
    fi
    print_success "Dependencias instaladas"
else
    print_success "Dependencias ya están instaladas"
fi

echo ""
print_info "Verificando datos en la base de datos..."
LUGAR_COUNT=$(docker exec geospatial-db psql -U geouser -d geodata -t -c "SELECT COUNT(*) FROM lugares;" 2>/dev/null | xargs)

if [ "$LUGAR_COUNT" -gt 0 ]; then
    print_success "Base de datos contiene $LUGAR_COUNT lugares"
else
    print_warning "La base de datos parece estar vacía. Los datos se cargarán al iniciar el servidor."
fi

rint_success "Servicios iniciados correctamente"
echo ""
echo "Para iniciar el servidor:"
echo "  ${GREEN}cd backend && npm start${NC}"
echo ""
echo "Luego abre tu navegador en:"
echo "  ${BLUE}http://localhost:3000${NC}"
echo ""
echo "Comandos útiles:"
echo "  Ver logs de PostgreSQL:  ${YELLOW}docker logs geospatial-db${NC}"
echo "  Detener servicios:       ${YELLOW}docker-compose down${NC}"
echo "  Reiniciar servicios:     ${YELLOW}docker-compose restart${NC}"
echo ""
print_info "Presiona Ctrl+C en el servidor cuando quieras detenerlo"
echo ""


read -p "¿Deseas iniciar el servidor ahora? (s/n) " -n 1 -r
echo ""

if [[ $REPLY =~ ^[SsYy]$ ]]; then
    print_info "Iniciando servidor..."
    npm start
fi