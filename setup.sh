#!/bin/bash
# setup.sh — Configura e inicializa o projeto Petrobras AI
set -e

CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'
BOLD='\033[1m'

echo ""
echo -e "${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║   🛢️  PETROBRAS AI — Setup Automático        ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════════╝${NC}"
echo ""

# Verifica Node.js
if ! command -v node &>/dev/null; then
  echo -e "${RED}❌  Node.js não encontrado. Instale em: https://nodejs.org${NC}"
  exit 1
fi

NODE_VER=$(node -v | grep -oP '\d+' | head -1)
if [ "$NODE_VER" -lt 18 ]; then
  echo -e "${YELLOW}⚠️  Node.js v$NODE_VER encontrado. Recomendado: v18+${NC}"
fi
echo -e "${GREEN}✓  Node.js $(node -v)${NC}"

# Vai para o diretório do script
cd "$(dirname "$0")/backend"

# Instala dependências
echo ""
echo -e "${CYAN}📦 Instalando dependências...${NC}"
npm install --silent
echo -e "${GREEN}✓  Dependências instaladas!${NC}"

# Cria .env se não existir
if [ ! -f .env ]; then
  cp .env.example .env
  echo -e "${GREEN}✓  Arquivo .env criado a partir do .env.example${NC}"
  echo -e "${YELLOW}ℹ️  Para usar o Gemini AI real, edite backend/.env e adicione sua GEMINI_API_KEY${NC}"
  echo -e "${YELLOW}   Obtenha em: https://aistudio.google.com/app/apikey${NC}"
else
  echo -e "${GREEN}✓  Arquivo .env já existe.${NC}"
fi

# Inicializa banco de dados
echo ""
echo -e "${CYAN}🔧 Inicializando banco de dados SQLite...${NC}"
node database/init.js
echo ""

echo -e "${BOLD}${GREEN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${GREEN}║   ✅  SETUP CONCLUÍDO!                       ║${NC}"
echo -e "${BOLD}${GREEN}╚══════════════════════════════════════════════╝${NC}"
echo ""
echo -e "Para iniciar o servidor:"
echo -e "  ${CYAN}cd backend && node server.js${NC}"
echo ""
echo -e "Depois acesse: ${CYAN}http://localhost:3001${NC}"
echo ""
