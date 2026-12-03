#!/bin/bash

cd "$(dirname "$0")"

echo "🚀 A iniciar Plano Financeiro..."

# Verificar se node_modules existe
if [ ! -d "node_modules" ]; then
  echo "📦 A instalar dependências..."
  npm install
fi

# Verificar se build existe
if [ ! -d "build" ]; then
  echo "🔨 A criar build..."
  npm run build
fi

echo "🖥️ A abrir VeltroPRO..."
./node_modules/.bin/electron .

echo "✅ Aplicação terminada."
