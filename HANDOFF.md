# HANDOFF — Veltro Pro (`v2.3.3`)

Última atualização: 2026-12-31 · Baseline estável **`v2.3.3`** (branch `main`, macOS *local-first*).

## 1. Objetivo & Arquitetura Atual
Aplicação desktop **macOS** *local-first* de gestão financeira pessoal, portfólio, planeamento FIRE e fiscalidade portuguesa (`pt-PT`).

- **Stack:** Electron + React 18 + Vite 8 + Recharts + SQLite (`node:sqlite`, `cashboard.db` / `cashboard.db.enc` AES-256-GCM).
- **Temas:** 4 presets (`Obsidian`, `Midnight Slate`, `Emerald Private`, `Nordic Light` via `body.theme-light`), tokens `--v-*` WCAG AA (`>= 4.5:1`) e utilitário `withAlpha()` em `src/utils/colorUtils.ts`.
- **Páginas:** `Home.js`, `Movimentos.js` (`src/pages/movimentos/`), `Tracker.js` (`src/pages/tracker/`), `Planning.js` (`src/pages/planning/`), `Portfolio.js` (`src/pages/portfolio/`), `PensoesPT.js` (`src/pages/pensoes/`), `Configuracoes.js` (`src/pages/configuracoes/`), `Relatorio.js`.
- **TypeScript estrito (`0` `any`):** `src/engine/` (`11/11` ficheiros `.ts`, 100%) e `src/utils/` (`5/5` ficheiros `.ts`, 100%: `brokerStatementParser.ts`, `colorUtils.ts`, `irsExportUtils.ts`, `statementParser.ts`, `trackerSync.ts`).
- **Armazenamento local:** quando empacotada (`app.isPackaged`), `dados.json` e `backups/` residem em `~/Library/Application Support/veltro-pro/` e o SQLite em `~/.cashboard/cashboard.db.enc` (permissões `0o600`, escrita atómica, rotação 30 dias).

## 2. Invariantes Inegociáveis
- **Zero novos pacotes npm desnecessários**, **zero serviços cloud pagos**, **zero dados pessoais** em Git, logs ou testes (`os.tmpdir()` apenas).
- **`src/pages/Portfolio.js` (aba `Transações`):** congelado e 100% intocado.
- **Navegação & Privacidade:** `<VeltroTabs>` imediatamente abaixo de `<PageHeader>` em todas as páginas com sub-abas; `.money-blur` em todos os valores monetários sensíveis (incl. `Coast FIRE (meta hoje)` em `Relatorio.js`).
- **Segurança Electron:** `CSP script-src 'self'` (`index.html`), `0` `sendSync`, `14/14` IPCs `cashboard-*` protegidos por `assertTrustedSender` + `isSqliteLocked()`, rate-limit/lockout persistido (`.veltro-lockout.json`, 5 tentativas → 30s) alinhado em `security-verify-pin`, `security-enable-encryption`, `security-disable-encryption`, `security-reconcile-encryption` e `backups-restore-sqlite`, rollback atómico anti-`hybridState`, limpeza `finally` + sweep PID-aware em `os.tmpdir()` e timeouts HTTP explícitos (`fetchWithTimeout`).
- **Qualidade & Regressão (baseline `v2.3.3`):**
  - `npm audit --omit=dev`: `found 0 vulnerabilities`
  - `npx tsc --noEmit`: `0` erros | `npm run build`: `0` erros, `0` avisos
  - `npm test`: `177/177` pass (`0` fail) | Playwright E2E (`all-in-one` + `onboarding`): `2/2` pass, `0` `waitForSelector` / `0` `isVisible()`
  - Ficheiros `> 1.000` linhas: `0` | `: any` / `as any` em `src/**/*.ts`: `0`
  - `!important`: `0` em `src/index.css` (`4` linhas `@media print` em `Relatorio.js`)
  - `WebkitBackgroundClip` / `WebkitTextFillColor: "transparent"`: `0`
  - `${...}HH` fora de `src/pages/Portfolio.js`: `0` (`withAlpha()`)
  - `hexOutsideCss <= 153` | `backdrop-filter: blur == 2` (`.veltro-modal-backdrop`) | `React.memo >= 13` | WCAG AA `--v-*`: `10/10` (`>= 4.5:1`)

## 3. Comandos de Validação, Build & Release (macOS)
```zsh
cd /Users/vitorreis/Documents/VeltroPRO
npm audit --omit=dev && npx tsc --noEmit && npm run build && npm test
npx playwright test tests/e2e/all-in-one.spec.js tests/e2e/onboarding.spec.js
npm run dist:mac
rm -rf "/Applications/Veltro Pro.app" && (cp -R "dist/mac-arm64/Veltro Pro.app" "/Applications/Veltro Pro.app" 2>/dev/null || cp -R "dist/mac/Veltro Pro.app" "/Applications/Veltro Pro.app")
```
- Em E2E no macOS, usar `Control+h` (não `Meta+h`, intercetado pelo macOS Hide App).

## 4. Resumo das Releases (`v2.0.0` → `v2.3.3`)
- **`v2.0.0` (`97ae8ba`):** `src/engine/` 100% TypeScript (`11/11`), parser CSV corretoras EU/PT (`DEGIRO`/`T212`/`IBKR`), `calcAnexoJResumo` (Anexo J E11), tokens `--v-*` e `React.memo` (`13`).
- **`v2.1.0` (`dba2221`):** WCAG AA `10/10` `--v-*` (`>= 4.5:1`), `0` `any` em `.ts`, cartão Anexo J + pré-visualização CSV em `PortfolioFiscalidadeTab.js`, `src/utils/` 100% TS.
- **`v2.2.0` (`562c2a1`):** Design System & Layout Polish (`hexOutsideCss 241 → 162`), `:focus-visible` global, scrollbars Dark/Light e blindagem `1280×800`.
- **`v2.2.1` (`b2b8c5f`):** Hotfix visual macOS (`PageHeader` cor sólida, `PageShell` `paddingBottom: 96`, `ToastContext` no topo, `withAlpha()`, hierarquia `z-index`, backdrops adaptativos e `VeltroDatePicker` flip-up).
- **`v2.3.0` (`1bbe144`):** Matriz E2E real 4 temas (`1280×800`), `withAlpha()` total fora de `Portfolio.js` (`0` `${...}HH`), `backdrop-filter: blur` (`25 → 2`), `hexOutsideCss: 153`, **Saúde dos Backups** + restauro assistido seguro (`backups-status`, `backups-restore-sqlite`), exportação CSV Anexo J (E11) & Mais-Valias (G/G1) e importação opt-in idempotente de corretoras.
- **`v2.3.1` (`2622775`):** Rate-limit/lockout (`.veltro-lockout.json`, 5 tentativas → 30s) alinhado em `backups-restore-sqlite` (`electron/ipc/security.js`), teste comportamental `tests/v231Behavioral.test.mjs` (`165/165`) e consolidação do `HANDOFF.md`.
- **`v2.3.2` (`b7fd450`):** Segurança fail-closed em `backups-restore-sqlite`/`security-set-pin`/`security-enable-encryption`/`security-disable-encryption` (lockout, rollback anti-`hybridState`, sync `kv_store`), guardas `cashboard-delete-tx`/`cashboard-delete-account`, `cleanupTempSqlite` `finally` + sweep PID-aware, `fetchWithTimeout` em `market.js`, rigor fiscal PT (`DEGIRO`/`T212`/`IBKR`, `ajuste`, CSV formula neutralization, `calcMaisValiasRealizadas`, `twrIndex` homogéneo, XIRR com `custos`/sem `troca`, `capCryptoPct` normalizado, `FS_2027`/`IDADE_NORMAL_2028_ANOS` + Art. 37.º DL 187/2007, bolsas separadas Anexo G), reconciliação `AppContext`/`Configuracoes`/`.money-blur` em `Relatorio.js` e `tests/v232Behavioral.test.mjs`.
- **`v2.3.3`:** Modularização de `electron/ipc/backups.js` (extraindo `export-encrypted-backup`, `backups-status` e `backups-restore-sqlite` com lockout partilhado e `security.js` < 750 linhas), paridade MoM homogénea (`calcHomogeneousMoMPct` em `trackerSync.ts`, `AppContext.js`, `Relatorio.js`, `Home.js`), janela `±3` dias DEGIRO `D+1` (`brokerStatementParser.ts`) + `calcAnexoJResumo` sem inflacionar `numPagamentos` em linhas de retenção órfã, `useModalA11y` nos 5 overlays em falta (`CopilotDrawer`, `CommandPalette`, `OnboardingTour`, `PlanningEditorModal`, `TrackerChecklistModal`) e `tests/v233Behavioral.test.mjs` (`177/177`).

## 5. Lembrete Operacional — Janeiro 2027
- **Transição salarial (Janeiro 2027):** o motor aplica crescimento salarial anual (`+2%`) no mês de aniversário (`planStartMonth`) sobre `base_sal` (com âncora `salGrowthAnchorYm`). Após atualizar o salário em Janeiro de 2027, definir o crescimento anual dessa fase para `0%` durante 2027 caso não se pretenda acumular `+2%` no mês de aniversário.
- **Uso diário no Mac:** abrir sempre `/Applications/Veltro Pro.app` para não divergir `~/Library/Application Support/veltro-pro/dados.json` de eventuais ficheiros locais de desenvolvimento.
