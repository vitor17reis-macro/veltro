# Veltro

Aplicação de gestão financeira pessoal **local-first**, construída com **Next.js 16**, **React 19**, **TypeScript**, **SQLite (`better-sqlite3`)** e **Electron**. Todos os dados ficam exclusivamente no dispositivo do utilizador, sem servidores externos nem telemetria.

## Funcionalidades Principais

- **Visão Geral & Cockpit**: Património líquido, fluxo de caixa mensal, runway de emergência e alertas preditivos.
- **Motor de Amortização Híbrida**: Distribui despesas/receitas anuais ou plurimensais ao longo dos respetivos ciclos.
- **Análise & Projeções**: Deteção de anomalias estatísticas (*leave-one-out*), simulador de cortes por categoria, cenários otimista/provável/pessimista e *stress test*.
- **Saúde Financeira & FIRE**: Score composto (poupança, emergência, despesas, investimento, orçamento), radar de equilíbrio e calculadora FIRE.
- **Automações**: Regras locais para categorização automática de transações.
- **Privacidade & Segurança**:
  - Proteção `Origin` contra CSRF nas rotas locais.
  - Backups locais cifrados em repouso com **AES-256-GCM** (`.db.enc`, permissões `0o600`).
  - Modo Privacidade na interface para ocultar valores monetários.

## Stack Tecnológica

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript (`strict`), Tailwind CSS, Recharts, Framer Motion, Lucide Icons
- **Persistência**: SQLite local via `better-sqlite3` (WAL mode + foreign keys)
- **Desktop**: Electron (macOS `.dmg` e Windows `.exe` / portable)
- **Mobile**: Interface responsiva + PWA (`manifest.webmanifest`) instalável no Safari (iOS) e Chrome (Android) via rede local

## Como Correr Localmente

```bash
# 1. Instalar dependências
pnpm install

# 2. Correr em desenvolvimento web
pnpm dev

# 3. Correr em modo Electron (Desktop)
pnpm run electron:dev
```

## Testes & Verificação

```bash
# TypeScript & ESLint
npx tsc --noEmit
pnpm lint

# Suite completa (unitários, smoke e integração HTTP + SQLite)
pnpm test
```

## Empacotamento Desktop

```bash
# macOS (.dmg)
pnpm run dist:mac

# Windows (.exe NSIS / portable)
pnpm run dist:win
```

> **Nota sobre iOS e Android**: Como a aplicação utiliza Node.js e `better-sqlite3` nativo no servidor local, não gera `.ipa` nem `.apk` nativos diretamente. Em dispositivos móveis, pode ser instalada como **PWA** a partir do browser (Safari no iOS / Chrome no Android) acedendo ao servidor local na rede Wi-Fi.
