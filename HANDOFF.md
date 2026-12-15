Última atualização: 2026-12-15 - Correção sincronização Tracker/SQLite, âncora de crescimento salarial (`salGrowthAnchorYm`), `sal` dinâmico em `AppContext`, histórico de versões em Configurações e rebuild `.dmg` (87/87 testes).

# HANDOFF — Veltro Pro (Sessão Atual)

## 1. OBJETIVO
Manter e evoluir o **Veltro Pro** (`/Users/vitorreis/Documents/VeltroPRO`), app desktop macOS/Windows de finanças pessoais (Electron + React + Vite 8 + SQLite encriptado AES-256-GCM), garantindo zero regressões, UI consistente e instalador `.dmg` funcional ligado ao `userData` do utilizador.

## 2. ESTADO ATUAL
- **Feito e a funcionar (publicado em `origin/main` até commit `bda0f58`):**
  - Dropdowns unificados em `DarkDropdown` (`src/components/DarkDropdown.js`); `VeltroSelect.js` removido.
  - SQLite migrado de `/usr/bin/sqlite3` CLI para `node:sqlite` nativo (`DatabaseSync`) com `PRAGMA journal_mode = WAL`, `busy_timeout = 5000` e `wal_checkpoint(TRUNCATE)` antes da encriptação.
  - Estado de `dados.json` unificado na tabela `kv_store` em SQLite com migração automática e backup `dados.json.pre-sqlite.bak`.
  - Polimento UI/UX: contraste WCAG AA, `tabular-nums`, `<VeltroChartTooltip />`, `<VeltroEmptyState />`, `<VeltroSkeleton />`, `Sidebar.js` com indicador ativo + tooltips + atalhos (`⌘1`–`⌘7`, `⌘P`), `titleBarStyle: 'hiddenInset'` no macOS, 6 opções de tipo de letra em Configurações (`--app-font` / `--app-font-heading`).
  - `Heatmap` em `PortfolioCharts.js` refeito em grelha responsiva; `calcPlanAccuracy` em `src/engine/index.js` corrigido para comparar aporte mensal real (`>= 95%`).
  - `package.json` inclui `electron/**/*` no `app.asar`; `electron.js` usa `app.getPath('userData')` (`~/Library/Application Support/veltro-pro/`) quando empacotado.
  - Novo `.dmg` gerado em `dist/Veltro Pro-1.0.0.dmg` e `dados.json` copiado para `~/Library/Application Support/veltro-pro/dados.json`.
  - Suíte `npm test` (**87/87**), `npm run build` e `npm run test:e2e` (**1/1**, 7 rotas + `pageerror` + `Control+H`/`K`) a passar.
  - Sincronização Tracker/SQLite (`src/utils/trackerSync.js`, `electron/sqlite.js`), âncora de crescimento salarial (`salGrowthAnchorYm` em `src/engine/index.js` + `Planning.js`), `sal` dinâmico em `AppContext.js`, histórico de versões de parâmetros em `Configuracoes.js` e exibição de alteração salarial agendada em `PlanningPanels.js`.
- **A meio / Em falta:** Nenhuma tarefa técnica pendente; apenas acompanhamento futuro se o utilizador quiser publicar Release no GitHub ou ajustar parâmetros salariais em Janeiro 2027.

## 3. DECISÕES TOMADAS
- **Reajustes cirúrgicos em vez de redesign total:** Preserva o fluxo `2.º Movimentos → 3.º Auditoria → 4.º Portfólio` e zero regressões em `Home.js`.
- **`userData` quando empacotado (`app.isPackaged`):** `dados.json` e `backups/` ficam em `~/Library/Application Support/veltro-pro/`; em modo dev/local mantêm-se na raiz do projeto.
- **Crescimento salarial anual:** O motor aplica `+2%` no mês de aniversário (`mo === 4` / `planStartMonth`) sobre `base_sal`; para não aplicar `+2%` em 2027 após atualização salarial em Janeiro, o utilizador deve pôr `0%` nessa fase durante 2027.

## 4. TENTADO E FALHOU
- `Meta+h` no Playwright macOS é intercetado pelo sistema operativo (Hide App) — usar `Control+h` nos testes E2E.
- `app.getPath('userData')` resolve para `veltro-pro` (campo `name` de `package.json`), não `Veltro Pro`.
- Sem `"electron/**/*"` em `build.files` do `package.json`, o `.dmg` falha no arranque com `Cannot find module './electron/market'`.

## 5. CONTEXTO TÉCNICO
- **Stack:** Electron 45.3.4, React 18.3.1, Vite 8.4.2, Node `v22.18.0` (`node:sqlite`), Playwright 1.66.0.
- **Comandos:** `npm test` (81 testes), `npx tsc --noEmit`, `npm run build`, `npm run test:e2e`, `npm run dist:mac`.
- **Ficheiros principais:** `electron.js`, `electron/sqlite.js`, `package.json`, `src/App.js`, `src/index.css`, `src/theme/index.js`, `src/layout/Sidebar.js`, `src/pages/Configuracoes.js`, `src/pages/PortfolioCharts.js`, `src/engine/index.js`, `tests/e2e/electron-smoke.spec.js`.

## 6. TRECHOS CRÍTICOS
- `electron.js`: `USER_DATA_DIR` (`app.isPackaged ? app.getPath('userData') : __dirname`), `openSqliteDb`, `sqliteQueryJson`, `sqliteExec`.
- `src/engine/index.js`: linhas 97-100 (crescimento salarial) e 1950-1967 (`calcPlanAccuracy`).

## 7. PREFERÊNCIAS E REGRAS
- Idioma: **Português Europeu (pt-PT)**.
- Zero dados pessoais no repositório (`dados.json`, `*.db`, `*.enc`, `backups/` no `.gitignore`).
- Custo zero (sem certificados pagos Apple/Windows).

## 8. PROBLEMAS EM ABERTO
- Usar apenas a app instalada (`/Applications/Veltro Pro.app`) no dia-a-dia para não divergir `~/Library/Application Support/veltro-pro/dados.json` do `dados.json` da pasta do projeto (o SQLite `~/.cashboard/cashboard.db.enc` é partilhado).

## 9. PRÓXIMOS PASSOS
1. Confirmar `git status` limpo em `/Users/vitorreis/Documents/VeltroPRO`.
2. Aguardar próximo pedido do utilizador (ex.: ajuste de parâmetros em Janeiro 2027, novas funcionalidades ou GitHub Release).

## 10. ACESSOS E PERMISSÕES
- `npm run build`, `npm run test:e2e`, `npm run dist:mac`, `git commit`/`push` e cópias para `~/Library/Application Support/` requerem `BypassSandbox: true`.

---

# Histórico Anterior

# HANDOFF — Veltro Pro

## 1. Objetivo Atual
Preparar o **Veltro Pro** (`/Users/vitorreis/Documents/VeltroPRO`) para partilha pública no GitHub (`https://github.com/vitor17reis-macro/veltro.git`, branch `main`), garantindo zero dados pessoais hardcoded, horizonte dinâmico por utilizador até aos 67 anos, documentação visual completa (`README.md` com 14 screenshots demo) e base sólida para futuras releases (`.dmg` / `.exe`).

## 2. Estado Atual (Concluído vs. Pendente)
**Concluído (e publicado em `origin/main` até commit `627d6a1`):**
- Arquitetura modularizada: `electron/crypto.js`, `electron/market.js`, `electron/sqlite.js`, `src/components/SalaryFunnelSVG.js`, `tsconfig.json`, `src/types/veltro.d.ts`.
- Histórico patrimonial (`net_worth_history` em SQLite) + integração API Binance.
- Remoção de predefinições pessoais: avatar `"V"` (ex-`"VR"`), defaults genéricos (`Ana Ferreira`, `1995`), horizonte dinâmico até aos **67 anos** (removido hardcode de 417 meses).
- Segurança: proteção contra gravação parcial em `guardarDados()` + testes de regressão.
- `README.md` atualizado com **14 screenshots** de demonstração em `docs/screenshots/` (conta fictícia *Ana Ferreira*) seguindo o fluxo recomendado (Onboarding 4 passos → Movimentos → Auditoria Automática → Portfólio → Visão Geral → O Meu Plano → Pensões PT → Configurações/PIN).

**Pendente (opcional / próximos ciclos):**
- Gerar e publicar GitHub Release com instaladores nativos (`npm run dist:mac` / `npm run dist:win`) se o utilizador quiser botão direto de download.
- (Opcional) Vídeo/GIF curto (10–20s) para o portfólio web (`vitoreis.vercel.app`).
- Investigar/corrigir no modo demo/real o botão `"Auto-Preencher SQLite"` / `"Sincronizar"` em Auditoria Mensal (`/#/tracker`) caso devolva `"Sem movimentos encontrados no CashBoard para este mês"` quando o `byYearMonth`/`byPlanM` tem formato diferente.

## 3. Decisões Arquiteturais e Regras
- **Zero dados pessoais no repo:** `.gitignore` exclui `dados.json`, `backups/`, `*.bak*`, `*.enc`, `*.db`, `build/`, `dist/`. Todos os exemplos/screenshots usam apenas a conta fictícia *Ana Ferreira* (`1995`).
- **Horizonte dinâmico aos 67 anos:** Nunca voltar a assumir `417` meses fixos; o cálculo deriva do `birthYear` do utilizador até aos 67 anos.
- **Fluxo recomendado de dados:** 2.º ícone (**Movimentos**) → 3.º ícone (**Auditoria Mensal**, automática a partir dos movimentos) → 4.º ícone (**Portfólio**, registando primeiro o aporte em Movimentos).
- **Segurança Electron:** Manter `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP em `public/index.html`, AES-256-GCM com `scrypt` e bloqueio PIN/Touch ID.
- **Idioma:** Português Europeu (`pt-PT`) em toda a UI, documentação e comunicação.

## 4. Ficheiros-Chave
- `/Users/vitorreis/Documents/VeltroPRO/README.md` — Guia visual completo com 14 screenshots e fluxo recomendado.
- `/Users/vitorreis/Documents/VeltroPRO/docs/screenshots/` — 14 PNGs (`01_onboarding_perfil.png` a `14_configuracoes_pin.png`).
- `/Users/vitorreis/Documents/VeltroPRO/preload.js` — Contrato exato de `window.electronAPI` (34 linhas, todos os canais IPC).
- `/Users/vitorreis/Documents/VeltroPRO/electron/sqlite.js` — Agregador `computeCashboardAggregates`, `mapCategoryToTrackerBucket`, `mapInvestmentToTrackerBucket`.
- `/Users/vitorreis/Documents/VeltroPRO/electron/crypto.js` — Encriptação AES-256-GCM e PIN/scrypt.
- `/Users/vitorreis/Documents/VeltroPRO/electron/market.js` — Cotações de mercado e integração Binance.
- `/Users/vitorreis/Documents/VeltroPRO/src/types/veltro.d.ts` — Tipagem base do estado e `electronAPI`.

## 5. Becos sem Saída / O que NÃO funcionou
- **Browser subagent (`webview_browser`) sem Electron:** `page.addInitScript`, `page.evaluate`, `page.route` e acesso direto a `localStorage` não são suportados na facade do `webview_browser`. Sem `window.electronAPI`, `Movimentos` e `Portfólio` falham com `"Erro ao guardar"` e o gráfico histórico fica preso em `"A carregar histórico patrimonial..."`.
  - **Solução comprovada:** Servir `build/` com um servidor Node local temporário que injeta `<script src="/__demo_shim.js"></script>` em `index.html` implementando os métodos de `preload.js` em memória — zero alterações ao código de produção.
- **Workspace fora do sandbox:** O workspace ativo da sessão era `/Users/vitorreis/Documents/CashBoard`, pelo que comandos em `/Users/vitorreis/Documents/VeltroPRO` (git, npm, cp) exigiram `BypassSandbox: true`. Na próxima sessão, abrir diretamente `/Users/vitorreis/Documents/VeltroPRO`.
- **Auditoria Mensal (`/#/tracker`):** No shim demo, `"Auto-Preencher SQLite"` reportou `"Sem movimentos encontrados no CashBoard para este mês"` — verificar a estrutura exata esperada pelo componente Tracker em `cashboardLoad()` antes de mexer nessa sincronização.

## 6. Testes e Validação
```bash
# No diretório /Users/vitorreis/Documents/VeltroPRO
npm test        # Suíte unitária e de segurança (29+ testes, todos a passar)
npm run build   # Build de produção React (pasta build/)
npm run prod    # Executar app Electron localmente
npm run dist:mac # Empacotar .dmg / .zip (macOS)
```
Estado atual: `main` limpo e sincronizado com `origin/main` (`627d6a1`), build e testes a passar.

## 7. Próximo Passo Exato
Confirmar com o utilizador qual a próxima prioridade (ex.: corrigir/validar o botão `"Auto-Preencher SQLite"` em Auditoria Mensal, gerar release `.dmg`/`.exe` no GitHub Releases, ou gravar GIF/vídeo demo para `vitoreis.vercel.app`) e verificar `git status` em `/Users/vitorreis/Documents/VeltroPRO`.
