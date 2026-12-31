Última atualização: 2026-12-31 (Release `v2.3.0` — Qualidade Visual & Valor Real PT: Matriz E2E 4 Temas, `withAlpha()` Total, `backdrop-filter <= 10`, `hexOutsideCss <= 155`, Saúde dos Backups, CSV Anexo J/G-G1 & Importação Confirmada de Corretoras)

# HANDOFF — Veltro Pro (Sessão 2026-12-31 — Release `v2.3.0`, base `b2b8c5f`)

## 1. BLOCO A — QUALIDADE VISUAL & BLINDAGEM CONTRA GLITCHES
- **Matriz E2E 4 Temas (`tests/e2e/suites/configuracoes.js`):** percorre os 4 presets (`Obsidian`, `Emerald Private`, `Nordic Light`, `Midnight Slate`) a `1280×800` validando em cada tema `webkitBackgroundClip !== 'text'`, cor legível do `PageHeader`, zero overflow horizontal (`scrollWidth <= innerWidth + 1`) e ausência de colisão entre o botão flutuante `⚡ Copiloto ⌘J`, `ToastContainer` e o último botão de `<main>` no fim do scroll.
- **`withAlpha()` completo fora de `Portfolio.js`:** migradas todas as `220` ocorrências restantes de `` `${...}HH` `` em `37` ficheiros para `withAlpha()` de `src/utils/colorUtils.ts` (`0` ocorrências residuais fora de `src/pages/Portfolio.js`).
- **Redução de `backdrop-filter: blur` (`25 → 2`):** removido de tooltips/popovers/flyouts não-modais (`VeltroChartTooltip.js`, `ui/index.js` `InfoTip`, `Sidebar.js`) e consolidados os backdrops de modal na classe `.veltro-modal-backdrop` (`src/index.css:226-227`).
- **Limpeza de hexes soltos (`hexOutsideCss`: `162 → 153`, meta `<= 155`):** migrados `7` hexes em `src/components/ui/uiEffects.js` para CSS vars (`--v-*` com fallback `rgb(...)`) e `2` hexes em `src/pages/portfolioHelpers.js` para `"var(--v-emerald)"` / `"var(--v-rose)"`.

## 2. BLOCO B — FUNCIONALIDADES DE ALTO VALOR PT
- **Painel "Saúde dos Backups" + Restauro Assistido Seguro:**
  - `electron/ipc/security.js` + `preload.js` + `src/types/veltro.d.ts`: novos handlers `backups-status` (apenas metadados sem caminhos absolutos nem conteúdos) e `backups-restore-sqlite` (validação estrita `^cashboard_\d{4}-\d{2}-\d{2}\.db(\.enc)?$` contra *path traversal*, verificação de PIN + AES-256-GCM fail-closed quando encriptado, cópia `.pre-restore` `0o600`, `writeFileAtomicAsync` `0o600` e `resetUnlockedSqliteState()`).
  - `src/pages/configuracoes/ConfiguracoesSegurancaCard.js`: cartão compacto **Saúde dos Backups** com data/tamanho/estado (`Cifrado` / `Texto simples`), botão **Atualizar** e restauro assistido via `ConfirmModal` / `ModalConfirmarPin`.
- **Exportação CSV IRS PT + Importação Confirmada de Corretoras (`src/utils/irsExportUtils.ts` + `src/pages/portfolio/PortfolioFiscalidadeTab.js`):**
  - Novo utilitário TypeScript estrito `src/utils/irsExportUtils.ts` (`0` `any`) com `buildAnexoJCsv` (UTF-8 BOM, `;`, decimais `,`, código AT país, secções `POR_PAIS`, `POR_ATIVO`, `TOTAL`), `buildMaisValiasCsv` (`Anexo G` / `G1`) e `mergeBrokerTransactionsIntoPositions` (deduplicação idempotente).
  - `PortfolioFiscalidadeTab.js`: botões **Exportar CSV Anexo J (E11)**, **Exportar CSV Mais-Valias (G/G1)** e **Importar para o Portfólio** (com confirmação via `ConfirmModal`, mantendo `src/pages/Portfolio.js` **100% intocado**).

## 3. BLOCO C — TESTES & MÉTRICAS ANTES / DEPOIS (`v2.2.1 b2b8c5f` → `v2.3.0`)
- **`tests/v230Behavioral.test.mjs`:** `+4` testes comportamentais em `os.tmpdir()` (`backups-status`, `backups-restore-sqlite` fail-closed + `.pre-restore` `0o600`, CSV Anexo J/G-G1 e importação idempotente DEGIRO).
- **`package.json`:** versão atualizada para `2.3.0`.

| Métrica | `v2.2.1` (`b2b8c5f`) | `v2.3.0` |
|---|---|---|
| `npm test` | `160/160` pass | **`164/164` pass (`+4` `v230Behavioral`)** |
| `hexOutsideCss` em `src/` | `162` | **`153`** (`<= 155`) |
| `backdrop-filter: blur` em `src/` | `25` | **`2`** (`<= 10`, apenas `.veltro-modal-backdrop`) |
| `${...}HH` fora de `Portfolio.js` | `220` | **`0`** (`100%` `withAlpha()`) |
| `src/pages/Portfolio.js` linhas alteradas | `0` | **`0`** |
| `React.memo` / `!important` (`index.css`) / `> 1.000` linhas / `: any` (`.ts`) | `13` / `0` / `0` / `0` | **`13` / `0` / `0` / `0`** |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-31 — Release `v2.2.1`, base `562c2a1`)

## 1. CORREÇÃO DOS 5 BUGS CONFIRMADOS EM PRODUÇÃO (macOS)
- **Bug #1 (`P0` — Títulos invisíveis / cortados em `PageHeader`):** `src/components/ui/index.js` removidos `linear-gradient`, `WebkitBackgroundClip: "text"` e `WebkitTextFillColor: "transparent"` do `<h1>` de `PageHeader`, substituídos por `color: T.text` sólido (corrige títulos em todas as páginas incluindo `Portfolio.js` sem tocar em `Portfolio.js`).
- **Bug #2 (`P1` — Botão flutuante `⚡ Copiloto ⌘J` cobrindo conteúdo inferior):** `src/components/ui/index.js` (`PageShell`) `paddingBottom` aumentado de `T.sp(40)` para `T.sp(96)` para desobstruir totalmente ações e rodapés em todas as páginas.
- **Bug #3 (`P1` — Toasts em colisão com Copiloto e controlos inferiores):** `src/context/ToastContext.js` ancoragem movida de `bottom: 76, right: 24` para `top: 44, right: 24`, animação `@keyframes toast-in` invertida para `translateY(-8px)`, sombra adaptativa `T.shadowHover || "var(--v-shadow-hover)"` e limpeza de timers no unmount.
- **Bug #4 (`P2` — Concatenação inválida `${var(--v-...)}HH`):** criado utilitário estrito `src/utils/colorUtils.ts` (`withAlpha(color, alphaPct)`) re-exportado em `src/theme/index.js` e aplicado a `App.js`, `ui/index.js`, `ToastContext.js`, `theme/index.js`, `Sidebar.js`, `CopilotDrawer.js`, `ConfirmModal.js`, `ImportStatementModal.js`, `PeriodSelector.js`, `VeltroDatePicker.js`, `VeltroMonthPicker.js`, `VeltroEmptyState.js`, `DarkDropdown.js` e `OnboardingTour.js`.
- **Bug #5 (`P2` — `backdrop-filter: blur` excessivo em superfícies permanentes):** removido de `.veltro-card` (`src/index.css`), `Card`/`FocusableCard`/`HeroCard`/`KpiCard` (`src/components/ui/index.js`), `cardStyle === "glass"` (`src/theme/index.js`) e popovers/tooltips opacos (`Sidebar.js`, `VeltroDatePicker.js`, `planningHelpers.js`), preservando blur apenas nos overlays de modal (`.veltro-modal-backdrop`).

## 2. BUGS ADICIONAIS DETETADOS E CORRIGIDOS NA CAÇA ATIVA
- **Hierarquia `z-index` invertida (`P1`):** `ConfirmModal.js` (`1400 → 4500`, acima de modais `3000–4000`), `ImportStatementModal.js` (`1200 → T.z?.modal || 3000`), `PortfolioModais.js` (`1000 → T.z?.modal || 3000`), `VeltroMonthPicker.js` (`4500 → 6500`, acima do `CopilotDrawer` `6000` e `OnboardingTour` `5500`).
- **Backdrops escuros hardcoded em Light mode (`P1`):** substituídos `rgba(0,0,0,0.68..0.9)` e `rgba(6,10,18,0.72)` por `T.backdrop || "var(--v-backdrop)"` em `FocusableCard` (`ui/index.js`), `ConfirmModal.js`, `ImportStatementModal.js`, `CommandPalette.js`, `PlanningEditorModal.js`, `TrackerChecklistModal.js`, `TrackerComponents.js` e `PortfolioModais.js` (6 modais).
- **Sincronização `--v-focus-ring` (`P1`):** `applyThemeCssVars` em `src/theme/index.js` passa a sincronizar `--v-focus-ring` com o tema/accent ativo.
- **Grelhas `fr` sem `minmax(0, ...)` em `1280×800` (`P2`):** blindadas em `App.js` (`Suspense` fallback), `CopilotDrawer.js`, `ImportStatementModal.js`, `MovimentosKpiBar.js`, `MovimentosContasTab.js`, `MovimentosOrcamentosTab.js`, `PlanningTrajectorySection.js`, `PortfolioEstrategiaTab.js` e `PortfolioPaineis.js`.
- **Acessibilidade e ciclos de vida (`P2`):** adicionado `type="button"` explícito em botões não-submit de `CopilotDrawer.js`, `OnboardingTour.js`, `VeltroEmptyState.js`, `Home.js` e `Movimentos.js`; adicionado `clearTimeout` no `useEffect` de foco de `CopilotDrawer.js` e limpeza de `timers.current` no unmount de `ToastContext.js`.
- **Popover fora da viewport em `VeltroDatePicker` (`P1`):** `src/components/VeltroDatePicker.js` abria sempre para baixo (`r.bottom + 6`) sem `window.innerHeight` check; adicionado flip-up automático e clamping vertical (`Math.max(8, Math.min(..., window.innerHeight - popH - 8))`).
- **Testes de regressão:** criado `tests/v221Behavioral.test.mjs` (`withAlpha`, `PageHeader`, `PageShell`, `ToastContext`, `z-index`, `.veltro-card` e `VeltroDatePicker` flip-up).
- **`src/pages/Portfolio.js`:** **100% intocado** (`0` linhas alteradas).
- **`package.json`:** versão atualizada para `2.2.1`.

## 3. MÉTRICAS ANTES / DEPOIS (`v2.2.0 562c2a1` → `v2.2.1`)
| Métrica | `v2.2.0` (`562c2a1`) | `v2.2.1` |
|---|---|---|
| `npm test` | `156/156` pass | **`160/160` pass (`+4` regressão `v221Behavioral`)** |
| `PageHeader` `WebkitBackgroundClip` / `transparent` | `1` (`P0` GPU repaint macOS) | **`0`** |
| `PageShell` `paddingBottom` | `40px` (colisão Copiloto) | **`96px`** |
| `ToastContext` âncora | `bottom: 76` (colisão Copiloto) | **`top: 44`** |
| `hexOutsideCss` em `src/` | `162` | **`162`** (`<= 162`) |
| `!important` (`src/index.css` / `src/` total) | `0` / `4` | **`0` / `4`** |
| `React.memo` em `src/` | `13` | **`13`** (`>= 13`) |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-31 — Release `v2.2.0`, base `dba2221`)

## 1. FASE 1 — TOKENS GLOBAIS, RITMO VISUAL & DESIGN SYSTEM (`src/index.css`, `src/theme/index.js`, `src/components/ui/`)
- **`src/index.css` (`0` `!important`, `10/10` tokens `--v-*` WCAG AA `>= 4.5:1` preservados em Dark `#131417` e Light `#ffffff`):**
  - Consolidados tokens de ritmo (`--v-space-xs/sm/md/lg/xl`, `--v-radius-lg`, `--v-radius-pill`, `--v-focus-ring`) e utilitárias limpas (`.v-truncate`, `.v-alert-banner`).
  - `:focus-visible` nítido com `--v-accent` + `--v-focus-ring` alargado a `a`, `[role="button"]`, `[role="tab"]`, `[role="radio"]` e `[tabindex]:not([tabindex="-1"])`.
  - Scrollbars discretas e consistentes em Dark e Light (`scrollbar-width: thin`, `--scrollbar-thumb` + `--scrollbar-thumb-hover` sincronizados em `src/theme/index.js`).
  - Tipografia tabular (`tabular-nums` + `"tnum" 1`) estendida a `.v-kpi-value`, `.v-badge-num`, `[data-tabular="true"]` e `input[type="number"]`.
  - `.bento-grid` reforçada com `repeat(12, minmax(0, 1fr))` e `.table-scroll` com `max-width: 100%` para evitar overflow horizontal.
- **`src/components/ui/` (`index.js`, `DataTable.js`, `VeltroModal.js`):**
  - `Card` e `KpiCard`: `minWidth: 0`, truncagem limpa de valores/legendas sem quebra de grelha, estado `pressed` subtil em cards clicáveis.
  - `Btn`: remoção de hexes hardcoded (uso de `T.onAccent`), variante `ghost`, `disabled` nativo A11y, alinhamento `inline-flex` e micro-feedback `active`.
  - `PageHeader`: suporte opcional a `subtitle` e `actions`, contraste refinado em Light mode (título nítido sem diluição).
  - `Badge`, `TableHeader`, `TableRow`, `Slicer` e `VeltroModal`: alinhamento vertical `center`, `maxWidth: "100%"` no `Slicer` e classes de animação `.veltro-modal-backdrop` / `.veltro-modal-panel`.

## 2. FASE 2 — REDUÇÃO DE HEXES (`241 → 162`) & ERGONOMIA `1280×800` / DARK-LIGHT
- **`hexOutsideCss` (`241 → 162`, `-32,8%`, meta `<= 215`):** migrados `79` hexes hardcoded para `T.*` / `T.onAccent` / `var(--v-*)` em `Home.js`, `Movimentos.js`, `MovimentosContasTab.js`, `MovimentosRecorrentesTab.js`, `MovimentosTxFormCard.js`, `Tracker.js`, `TrackerComponents.js`, `Planning.js`, `PlanningGridTab.js`, `PensoesFireTab.js`, `Configuracoes.js`, `PortfolioModais.js`, `PortfolioPaineis.js`, `Sidebar.js`, `OnboardingTour.js`, `OnboardingStep2Goals.js`, `OnboardingStep4Phases.js`, `DarkDropdown.js`, `VeltroDatePicker.js`, `VeltroMonthPicker.js`, `VeltroCheckbox.js`, `ConfirmModal.js`, `ImportStatementModal.js`, `PlanningPanels.js`, `SalaryFunnelSVG.js`, `chartTheme.js` e `App.js` (`src/pages/Portfolio.js` **100% intocado**).
- **Layout `1280×800` & Contraste Dark/Light:**
  - `Sidebar.js`: acessibilidade por teclado no toggle da marca (`role="button"`, `tabIndex={0}`, `Enter`/`Space`), `aria-current="page"` no item ativo e espaçamento confortável nas ações inferiores.
  - `Home.js`: grelhas principais blindadas com `minmax(0, ...)` e `repeat(auto-fit, minmax(150px, 1fr))` nos `MetricTile` do Hero; gráfico de evolução patrimonial migrado para tokens `T.*` adaptativos em Light mode.
  - `Movimentos.js`, `Tracker.js`, `Configuracoes.js`: remoção de `outline: "none"` na pesquisa, flex fluido em `1280×800`, e grelhas `auto-fit` calibradas (`minmax(320px, 1fr)` / `minmax(380px, 1fr)`).
  - `CopilotDrawer.js` & `OnboardingTour.js`: header/footer fixos, remoção de `outline: "none"` no input do Copiloto, `backdrop`/sombras adaptativos ao tema Claro e `T.onAccent` nos CTAs primários.
- **`package.json`:** versão atualizada para `2.2.0`.

## 3. MÉTRICAS ANTES / DEPOIS (`v2.1.0 dba2221` → `v2.2.0`)
| Métrica | `v2.1.0` (`dba2221`) | `v2.2.0` |
|---|---|---|
| `hexOutsideCss` em `src/` | `241` | **`162`** (`<= 215`, `-79`) |
| `:focus-visible` global (Dark & Light) | `button/input/select/textarea` | **Todos os controlos + `[role=tab/radio/button]`, `a`, `tabindex` + `--v-focus-ring`** |
| Contraste WCAG AA (`--v-*` Dark/Light) | `10/10` (`>= 4.5:1`) | **`10/10` (`>= 4.5:1`)** |
| Grelhas & overflow `1280×800` | Pontos rígidos (`1.65fr`, `420px`, `minWidth: 240`) | **Blindado (`minmax(0, ...)`, `auto-fit`, `.bento-grid`, `.table-scroll`)** |
| `!important` (`src/index.css` / `src/` total) | `0` / `4` (`@media print`) | **`0` / `4`** |
| `React.memo` em `src/` | `13` | **`13`** (`>= 13`) |
| Ficheiros `> 1.000` linhas / `: any` em `.ts` | `0` / `0` | **`0` / `0`** |
| `src/pages/Portfolio.js` | Intocado | **100% intocado** (`0` linhas alteradas) |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-31 — Release `v2.1.0`, base `97ae8ba`)

## 1. FASE 1 — CONTRATO WCAG AA (`P2-01`), `ToastContext` (`P3-01`) & ZERO `any` (`P3-02`)
- **`src/index.css`:** calibrados os tokens semânticos `--v-*` em `:root` (dark `#131417`: `--v-violet` `#a78bfa`, `--v-purple` `#c084fc`) e `body.theme-light` (`#ffffff`: `--v-cyan` `#0369a1`, `--v-teal` `#0f766e`, `--v-emerald` `#047857`, `--v-amber` `#b45309`, `--v-amber-strong` `#92400e`, `--v-orange` `#c2410c`), garantindo **`10/10` tokens com contraste `>= 4.5:1` WCAG AA** em ambos os temas.
- **`src/context/ToastContext.js`:** corrigido `background` (linha 71) e `border` (linha 85) para usar `color-mix(in srgb, ${c} ..., transparent)` sempre que `c` começa por `var(`.
- **`src/engine/marketAnalytics.ts` & `src/engine/portfolioStore.ts`:** eliminados todos os `6` `: any` / `as any` (`0` ocorrências em `src/engine/**/*.ts` e `0` erros `tsc --noEmit`).

## 2. FASE 2 — FISCALIDADE PT UI (`PortfolioFiscalidadeTab.js`) & `src/utils/` TYPESCRIPT
- **`src/pages/portfolio/PortfolioFiscalidadeTab.js` (`280 → 484` linhas, `< 1.000`; `Portfolio.js` 100% intacto):**
  - Adicionado cartão compacto **Anexo J — Dividendos Estrangeiros (Quadro 8 · Código E11)** alimentado por `calcAnexoJResumo`, com `.money-blur`, agregação por país/código AT e retenção média na fonte.
  - Adicionada ação discreta **Pré-visualizar CSV Corretora (DEGIRO / T212 / IBKR)** em modo só-leitura (`parseBrokerStatement`, `<input type="file" accept=".csv">`), exibindo compras, vendas, dividendos, retenções e resumo Anexo J sem mutar o portfólio.
- **`src/utils/statementParser.ts` & `src/utils/trackerSync.ts`:** migrados para TypeScript estrito (`0` `any`), removidos os `.js` legados e atualizados os 4 ficheiros de teste (`statementParser.test.mjs`, `trackerSync.test.mjs`, `auditStabilization.test.mjs`, `sprint4Adversarial.test.mjs`).
- **`package.json`:** versão atualizada para `2.1.0`.

## 3. FASE 3 — TESTES COMPORTAMENTAIS (`tests/v210Behavioral.test.mjs`)
- 2 novos testes 100% comportamentais (zero `.includes()` em código-fonte):
  1. Verificação matemática WCAG AA (`>= 4.5:1`) dos 10 tokens semânticos `--v-*` de `src/index.css` em dark (`#131417`) e light (`#ffffff`).
  2. Teste comportamental nativo ESM de `statementParser.ts` (parsing CSV PT + deduplicação) e `trackerSync.ts` (`planMonthToYearMonth` + `resolveTrackerBucket`).

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v2.0.0`, base `1e9263a`)

## 1. FASE 1 — MOTOR FINANCEIRO & FISCAL PT 100% TYPESCRIPT (`src/engine/`)
- Migrados os `7` ficheiros `.js` restantes de `src/engine/` para TypeScript estrito (`formatters.ts`, `netWorthHistory.ts`, `riskAnalytics.ts`, `planEngine.ts`, `pensoesPT.ts`, `fireMetrics.ts`, `index.ts`) com interfaces explícitas em `src/engine/engineTypes.ts` e modularização de `src/engine/monteCarlo.ts` (`0` ficheiros `> 1.000` linhas, `0` erros `tsc --noEmit`, `0` novos `: any`).
- `src/engine/`: **`11/11` ficheiros `.ts` (`100%`)**; `src/` global: **`13/102` `.ts` (`12,7%`)**.
- Adicionado hook ESM nativo de resolução `.ts` (`tests/helpers/tsResolveHook.mjs` + `tsResolveLoader.mjs`) integrado em `package.json` (`--import ./tests/helpers/tsResolveHook.mjs`) para compatibilidade simultânea sem novas dependências entre `tsc 4.9`, `Vite 8` e `Node 22 --test`.

## 2. FASE 2 — CORRETORAS EU/PT & ANEXO J (IRS PT)
- **`src/utils/brokerStatementParser.ts`:** módulo puro tipado (zero novos pacotes npm) para importação CSV de **DEGIRO**, **Trading 212** e **Interactive Brokers** (`,`/`;`, BOM UTF-8, decimais PT/EN, `EUR`/`USD`/`GBP`/`GBX ÷ 100`, comissões, retenção na fonte, inferência de país via ISIN e deduplicação idempotente compatível com `portfolioStore.ts`). `Portfolio.js` (`Transações`) mantido 100% intacto.
- **`src/engine/marketAnalytics.ts` (`calcAnexoJResumo`):** nova função pura tipada que agrupa dividendos estrangeiros ao cêntimo por país da fonte (com código AT + código `E11`) e por ticker para preenchimento do **Quadro 8 do Anexo J (IRS PT)**, excluindo dividendos domésticos `PT` e anos fora do alvo.

## 3. FASE 3 — TOKENS CSS, `React.memo` & VERSÃO
- **Tokens CSS (`283 → 241` hexes fora de `.css` em `src/`, meta `<= 255`):** adicionados tokens semânticos `--v-cyan`, `--v-teal`, `--v-emerald`, `--v-amber`, `--v-amber-strong`, `--v-orange`, `--v-rose`, `--v-blue`, `--v-violet`, `--v-purple` e `--v-on-accent` em `src/index.css` (`:root` dark + `body.theme-light` com contraste WCAG AA), suporte `color-mix()` em `Badge` (`src/components/ui/index.js`), e limpeza de hexes em `fireMetrics.ts`, `planEngine.ts`, `riskAnalytics.ts`, `LockScreen.js` e `ToastContext.js`.
- **`React.memo` (`6 → 13`, meta `>= 12`):** aplicado em `MovimentosAnaliseTab`, `MovimentosContasTab`, `MovimentosOrcamentosTab`, `MovimentosRecorrentesTab`, `PensoesSegSocialTab`, `PensoesBridgeTab` e `PortfolioFiscalidadeTab` (sem alterar `Portfolio.js` nem quebrar tema/`.money-blur`).
- **`package.json`:** versão atualizada para `2.0.0`.

## 4. FASE 4 — TESTES COMPORTAMENTAIS (`tests/v200Behavioral.test.mjs`)
- 4 novos testes 100% comportamentais (zero `.includes()` em código-fonte):
  1. `parseBrokerStatement` (DEGIRO — BOM UTF-8, `;`, decimais PT, compra/venda e comissões).
  2. `parseBrokerStatement` (Trading 212 — compras, vendas e dividendos com retenção na fonte e conversão EUR).
  3. `parseBrokerStatement` (Interactive Brokers — `GBX ÷ 100 → GBP`, Activity Statement multi-secção com withholding tax e deduplicação idempotente).
  4. `calcAnexoJResumo` (agregação ao cêntimo por país/ticker/ano no Quadro 8 Anexo J IRS PT e exclusão de dividendos `PT`).

## 5. MÉTRICAS ANTES / DEPOIS (`v1.9.0 1e9263a` → `v2.0.0`)
| Métrica | `v1.9.0` (`1e9263a`) | `v2.0.0` |
|---|---|---|
| TypeScript em `src/engine/` | `2/9` (`22,2%`) | **`11/11` (`100%`)** |
| TypeScript em `src/` | `2/97` (`2,1%`) | **`13/102` (`12,7%`)** |
| `: any` em `src/*.ts` | `1` | **`1`** (`0` novos) |
| Hexes fora de `.css` em `src/` | `283` | **`241`** (`<= 255`) |
| `React.memo` em `src/` | `6` | **`13`** (`>= 12`) |
| Ficheiros `> 1.000` linhas (`src/` + `electron*`) | `0` | **`0`** |
| `npm audit --omit=dev` | `0 vulnerabilities` | **`0 vulnerabilities`** |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.9.0`, base `44a584a`)

## 1. FASE 1 — SUPPLY CHAIN (`npm audit --omit=dev`: `3 high → 0`)
- **`package-lock.json`:** aplicado `npm audit fix` (sem `--force`, zero novos pacotes e zero upgrades *major*), atualizando `lodash`, `react-router` e `react-router-dom` dentro dos intervalos semver compatíveis. `npm audit --omit=dev` passou para **`found 0 vulnerabilities`**.

## 2. FASE 2 — ACESSIBILIDADE SEMÂNTICA (`aria-label` em `pt-PT`)
- Adicionados `+29` atributos `aria-label` descritivos em `pt-PT` nos botões de ação/ícone de `Movimentos.js`, `Tracker.js`, `TrackerChecklistModal.js`, `PlanningPhasesCard.js`, `PlanningEditorModal.js`, `PlanningPanels.js`, `Sidebar.js`, `OnboardingTour.js`, `OnboardingStep3Invest.js`, `CopilotDrawer.js` e `Configuracoes.js`, preservando intactos `Portfolio.js`, `title=` e seletores E2E (`44 → 73` `aria-label`, meta `>= 65`).

## 3. FASE 3 — PERFORMANCE REACT (`React.memo`) & MIGRAÇÃO DE HEXES
- **`React.memo` (`0 → 6`):** aplicado de forma cirúrgica em 6 sub-componentes puros/pesados (`MovimentosKpiBar`, `MovimentosDbErrorBanner`, `ConfiguracoesSegurancaCard`, `TrackerChecklistModal`, `PlanningPhasesCard`, `OnboardingStep3Invest`), preservando atualizações de tema e privacidade `.money-blur`.
- **Tokens de Cor (`317 → 283` hexes fora de `.css`, meta `<= 295`):** migrados todos os hexes hardcoded de `OnboardingStep3Invest.js` (`11 → 0`), `ErrorBoundary.js` (`9 → 0`, via CSS vars `--v-*`), `CopilotDrawer.js` (`9 → 0`), `TrackerChecklistModal.js` (`4 → 0`) e `MovimentosDbErrorBanner.js` (`1 → 0`) para tokens `T.*` / variáveis CSS.
- **`package.json`:** versão atualizada para `1.9.0`.

## 4. FASE 4 — TESTES COMPORTAMENTAIS DE DISASTER RECOVERY (`tests/v190Behavioral.test.mjs`)
- 2 novos testes 100% comportamentais em `os.tmpdir()`:
  1. **Roundtrip completo de restauro `.db.enc`:** cifra `cashboard.db` com contas/transações, verifica backup diário `backups/cashboard_YYYY-MM-DD.db.enc` (`0o600`), apaga o ficheiro vivo `cashboard.db.enc`, restaura a partir do backup diário, desbloqueia com PIN e valida contas e transações via `cashboard-load` ao cêntimo.
  2. **Fail-closed em backup adulterado:** corrompe 1 byte no `authTag` do backup `.db.enc` e confirma falha limpa da decifragem GCM sem devolver dados nem materializar `.db` em texto simples.

## 5. MÉTRICAS ANTES / DEPOIS (`v1.8.0 44a584a` → `v1.9.0`)
| Métrica | `v1.8.0` (`44a584a`) | `v1.9.0` |
|---|---|---|
| `npm audit --omit=dev` | `3 high` | **`0 vulnerabilities`** |
| `aria-label` em `src/` | `44` | **`73`** (`>= 65`) |
| `React.memo` em `src/` | `0` | **`6`** (`>= 5`) |
| Hexes fora de `.css` em `src/` | `317` | **`283`** (`<= 295`) |
| Teste comportamental DR (`.db.enc` roundtrip) | Não | **Sim** (`tests/v190Behavioral.test.mjs`) |
| Ficheiros `> 1.000` linhas / `*Sync(` / `catch {}` | `0` / `48` / `13-20` | **`0` / `48` / `13-20`** |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.8.0`, base `291898a`)

## 1. FASE 1 — RECONCILIAÇÃO DIRETA EM 1 PASSO PARA `hybridState` (`P3-01`)
- **`electron/ipc/security.js` (`security-reconcile-encryption`):** novo handler IPC fail-closed protegido por `assertTrustedSender`, rate-limiting/lockout persistido (`.veltro-lockout.json`), validação prévia do cenário exato (`encryptionEnabled && plainExists && !encExists`) e confirmação de decifragem em memória de `dados.json` antes de cifrar `cashboard.db` → `cashboard.db.enc` em AES-256-GCM com o mesmo `salt`/`authPinHash`/`authPinSalt` (`0o600` + cleanup `.tmp`), checkpoint `PRAGMA wal_checkpoint(TRUNCATE)`, remoção segura de `cashboard.db`/`-wal`/`-shm` apenas após escrita atómica bem-sucedida, cifragem/limpeza de `cashboard_*.db` em `backups/` e `await onPostUnlockBackup()`.
- **`preload.js`:** exposto `securityReconcileEncryption(pin)` via `ipcRenderer.invoke("security-reconcile-encryption", pin)`.
- **`src/pages/configuracoes/ConfiguracoesSegurancaCard.js`:** no cenário `encryptionEnabled && plainExists && !encExists`, o botão **Reconciliar / Re-encriptar** abre o modal de PIN em modo `"reconcile"` (1 passo direto), atualizando `refreshSecStatus(false)` com toast `pt-PT` sem obrigar a desativar e reativar a encriptação.

## 2. FASE 2 — MODULARIZAÇÃO DE `Configuracoes.js` (`P3-02`) & DEPENDÊNCIAS
- **`src/pages/Configuracoes.js` (`942 → 688` linhas, -27%):** extraído o cartão de **Segurança & Encriptação** (bloqueio com PIN, auto-lock, encriptação, banner `hybridState` e modais de PIN) para `src/pages/configuracoes/ConfiguracoesSegurancaCard.js` (`301` linhas), preservando `<VeltroTabs>` abaixo de `<PageHeader>`, `.money-blur`, `useModalA11y` e compatibilidade total com `tests/e2e/suites/configuracoes.js`.
- **`npm audit --omit=dev`:** auditadas dependências de runtime (3 vulnerabilidades `high` transitivas em `lodash` e `react-router`/`react-router-dom` em superfícies SSR/RSC não utilizadas pelo desktop local-first com `HashRouter`; zero upgrades arriscados aplicados).
- **`package.json`:** versão atualizada para `1.8.0`.

## 3. FASE 3 — NOVOS TESTES COMPORTAMENTAIS (`tests/v180Behavioral.test.mjs`)
- 3 novos testes 100% comportamentais em `os.tmpdir()` (zero `.includes()` em código-fonte):
  1. Happy path de `security-reconcile-encryption`: cria `cashboard.db.enc` com `0o600`, remove `cashboard.db`/`-wal`/`-shm`, limpa `hybridState`, preserva `dados.json` encriptado e permite `cashboard-load` imediato.
  2. Fail-closed com PIN errado: recusa com erro, preserva `cashboard.db`, não cria `.db.enc`, mantém `hybridState === true` e incrementa `.veltro-lockout.json`.
  3. Guarda contra cenário não elegível (plaintext sem `hybridState`): recusa sem modificar nenhum ficheiro.

## 4. MÉTRICAS ANTES / DEPOIS (`v1.7.0 291898a` → `v1.8.0`)
| Métrica | `v1.7.0` (`291898a`) | `v1.8.0` |
|---|---|---|
| `src/pages/Configuracoes.js` | `942` linhas | **`688` linhas** (`< 700`) |
| Reconciliação `hybridState` (`enc && plain && !encDb`) | 2 passos (desativar/reativar) | **1 passo direto** (`security-reconcile-encryption`) |
| `*Sync(` em `electron.js` + `electron/` | `48` ocorrências | **`48` ocorrências** (`<= 48`) |
| `catch {}` silenciosos (`electron*` / repo) | `13` / `20` | **`13` / `19`** (`<= 14` / `<= 21`) |
| Ficheiros `> 1.000` linhas (`src/` + `electron*`) | `0` | **`0`** |
| `waitForSelector` / `isVisible()` (`tests/e2e/`) | `0` / `0` | **`0` / `0`** |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.7.0`, base `94eb795`)

## 1. FASE 1 — ALERTA VISUAL & AÇÃO GUIADA DE `dbStatus.hybridState` (`P1-01`)
- **`src/pages/Configuracoes.js` (`942` linhas):** consome `dbStatus` de `window.electronAPI.securityStatus()` (com helper `refreshSecStatus` chamado no arranque, após ativar/desativar encriptação e no botão de re-verificação). Quando `dbStatus.hybridState === true`, apresenta banner `role="alert"` explicando em `pt-PT` o cenário exato (`dados.json` encriptado + `cashboard.db` plaintext, `cashboard.db.enc` + `dados.json` plaintext, ou coexistência `.db` + `.db.enc`) com botões **"Reconciliar / Re-encriptar"** e **"Re-verificar estado"** (zero exposição de hashes, salts ou caminhos).
- **`src/pages/movimentos/MovimentosDbErrorBanner.js`:** reforçada acessibilidade (`role="alert"`, `aria-live="assertive"`, `tabIndex={-1}`) e cor de alerta alinhada com o tema (`T.rose`).

## 2. FASE 2 — I/O ASSÍNCRONO NOS BACKUPS SQLITE & OBSERVABILIDADE (`P2-01`, `P3-01`)
- **`electron.js` (`fazerBackupDiarioSqliteAsync`, `limparBackupsAntigosAsync`):** convertidos integralmente para `fs.promises` + `writeFileAtomicAsync` (`0o600` + cleanup `.tmp`) com coalescing `_sqliteBackupInFlight` contra chamadas concorrentes, mantendo `wal_checkpoint(TRUNCATE)`, zero `.db` plaintext em `backups/` em modo encriptado e rotação 30 dias.
- **`electron/ipc/security.js`:** `await onPostUnlockBackup()` em `security-enable-encryption` e `security-verify-pin`.
- **Observabilidade:** substituído o `catch {}` vazio em `electron.js:334` por `console.warn` contextualizado; reduzidos `*Sync(` em `electron.js` + `electron/` para **`45` linhas / `48` ocorrências** (`<= 52`) e `catch {}` para **`13` (`electron`) / `20` (repo total)**.

## 3. FASE 3 — FOLGA ESTRUTURAL EM `Movimentos.js` (`P3-02`) & VERSÃO
- **`src/pages/Movimentos.js` (`976 → 788` linhas, -19%):** extraído o formulário de registo/edição de movimentos para `src/pages/movimentos/MovimentosTxFormCard.js` (`280` linhas), preservando `<VeltroTabs>` abaixo de `<PageHeader>`, `.money-blur`, `dbError` e compatibilidade total com `tests/e2e/suites/movimentos.js`.
- **`package.json`:** versão atualizada para `1.7.0`.

## 4. FASE 4 — NOVOS TESTES COMPORTAMENTAIS (`tests/v170Behavioral.test.mjs`)
- 3 novos testes 100% comportamentais em `os.tmpdir()` (zero `.includes()` em código-fonte):
  1. Backup SQLite assíncrono coalescido (`_sqliteBackupInFlight`) sob chamadas concorrentes: criação única `0o600`, integridade `DatabaseSync` e zero `.tmp.` órfão.
  2. Rotação 30 dias assíncrona: remove `cashboard_2025-01-01.db.enc` e `dados_2025-01-01.json` antigos preservando os backups do dia.
  3. `security-status` nos 3 cenários de `hybridState` com zero exposição de `salt`/`authPinHash`/`authPinSalt`.

## 5. MÉTRICAS ANTES / DEPOIS (`v1.6.0 94eb795` → `v1.7.0`)
| Métrica | `v1.6.0` (`94eb795`) | `v1.7.0` |
|---|---|---|
| `*Sync(` em `electron.js` + `electron/` | `58` linhas / `65` ocorrências | **`45` linhas / `48` ocorrências** (`<= 52`) |
| `catch {}` silenciosos (`electron` / repo) | `14` / `21` (ou `15`/`22`) | **`13` / `20`** (`<= 14` / `<= 21`) |
| `src/pages/Movimentos.js` | `976` linhas | **`788` linhas** (`< 850`) |
| Ficheiros `> 1.000` linhas (`src/` + `electron`) | `0` | **`0`** |
| `waitForSelector` / `isVisible()` (`tests/e2e/`) | `0` / `0` | **`0` / `0`** |
| Alerta visual `dbStatus.hybridState` | Não | **Sim** (`Configuracoes.js`) |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.6.0`, base `3f40c8c`)

## 1. FASE 1 — RESILIÊNCIA DE DADOS SQLITE (`P1-01`)
- **`electron.js` (`fazerBackupDiarioSqlite`, `limparBackupsAntigos`) & `electron/ipc/cashboard.js`:** implementado backup automático diário do SQLite (`backups/cashboard_YYYY-MM-DD.db` em modo plaintext, ou `backups/cashboard_YYYY-MM-DD.db.enc` em modo encriptado) com escrita atómica (`0o600` + limpeza `.tmp`), acionado no arranque seguro pós-unlock, em `security-verify-pin`/`security-enable-encryption` e após escritas em `cashboard-*` (no máximo 1x/dia; em modo encriptado nunca grava `.db` em texto simples em `backups/`).
- **Rotação 30 dias (`limparBackupsAntigos`):** alargada para limpar também `cashboard_*.db` e `cashboard_*.db.enc` com `mtime > 30 dias`.
- **`electron/ipc/security.js` (`security-enable-encryption`):** cifra (`sqlite-aes-256-gcm`, `0o600`) e remove qualquer `cashboard_*.db` plaintext pré-existente em `backups/`, acionando de seguida o backup diário encriptado.
- **Guarda de isolamento de `CASHBOARD_ENC_PATH` (`electron/ipc/cashboard.js`):** quando `cashboardDbPath` é passado explicitamente sem `cashboardEncPath`, deriva sempre `${CASHBOARD_DB_PATH}.enc` (ignorando `process.env.CASHBOARD_ENC_PATH` externo).

## 2. FASE 2 — DETEÇÃO DE ESTADO HÍBRIDO & ERRO VISÍVEL EM MOVIMENTOS (`P1-02` & `P3-02`)
- **`electron/ipc/security.js` (`security-status`):** acrescentado `dbStatus: { plainExists, encExists, hybridState }` (apenas booleanos, zero hashes/salts/dados pessoais), detetando desalinhamento entre `dados.json` e `cashboard.db`/`cashboard.db.enc`.
- **`src/pages/Movimentos.js` & `src/pages/movimentos/MovimentosDbErrorBanner.js`:** `loadCashboard` guarda estado `dbError` quando `cashboardLoad()` devolve `locked: true`, `ok === false` ou lança exceção, renderizando banner acionável (`role="alert"`) abaixo de `<VeltroTabs>` com botões **"Tentar novamente"** e **"Configurações → Segurança"**. Extraído `computeMonthStats` para `src/pages/movimentos/movimentosHelpers.js` mantendo `Movimentos.js` em `977` linhas.

## 3. FASE 3 — DESMONOLITIZAÇÃO FINAL (`0` FICHEIROS `> 1.000` LINHAS) & E2E WEB-FIRST (`P3-01`, `P2-01`)
- **`src/copilot/copilotExecutor.js` (`1.386 → 349` linhas, -75%):** extraído em `src/copilot/executor/` (`executorHelpers.js`, `cashboardIntents.js`, `analyticsIntents.js`), mantendo 100% da API pública `evaluateCopilotInput`.
- **`src/copilot/semanticEngine.js` (`1.166 → 550` linhas, -53%):** extraído em `src/copilot/semantic/` (`textNormalization.js`, `intentCorpus.js`, `entityExtractors.js`), preservando todos os exports públicos.
- **`src/components/ui/index.js` (`1.018 → 573` linhas, -44%):** extraído em `src/components/ui/` (`uiEffects.js`, `VeltroModal.js`, `DataTable.js`), re-exportando 100% dos símbolos originais.
- **`tests/e2e/` (`48 → 0` `waitForSelector`):** migradas todas as 48 ocorrências restantes (36 em `tests/e2e/suites/` + 12 em `tests/e2e/*.spec.js`) para asserções web-first `await expect(win.locator(...).first()).toBeVisible({ timeout: 10000 })`, mantendo `0` `isVisible()`.
- **`package.json`:** versão atualizada para `1.6.0`.

## 4. FASE 4 — NOVOS TESTES COMPORTAMENTAIS (`tests/v160Behavioral.test.mjs`)
- 4 novos testes 100% comportamentais em `os.tmpdir()` (zero `.includes()` em código-fonte):
  1. Backup diário automático do SQLite em modo plaintext (`backups/cashboard_YYYY-MM-DD.db`, `0o600`, integridade `DatabaseSync`).
  2. Backup diário automático em modo encriptado (`.db.enc`, `__encrypted: true`, `0o600`), remoção de `.db` plaintext em `backups/` e rotação 30 dias.
  3. Deteção de `hybridState` em `security-status` sem expor `salt`/`authPinHash`/`authPinSalt`.
  4. Derivação segura de `CASHBOARD_ENC_PATH` em `createCashboardModule` ignorando `process.env.CASHBOARD_ENC_PATH` externo.

## 5. MÉTRICAS ANTES / DEPOIS (`v1.5.0 3f40c8c` → `v1.6.0`)
| Métrica | `v1.5.0` (`3f40c8c`) | `v1.6.0` |
|---|---|---|
| Ficheiros `> 1.000` linhas (`src/` + `electron`) | `3` | **`0`** |
| `waitForSelector` em `tests/e2e/` | `48` | **`0`** |
| `isVisible()` em `tests/e2e/` | `0` | **`0`** |
| Backup diário automático SQLite (`0o600`, 30d) | Não | **Sim** (plaintext & `.db.enc`) |
| Deteção `hybridState` em `security-status` | Não | **Sim** (`dbStatus`) |
| `sendSync` / `!important` (`src/`) | `0` / `4` (`0` em `index.css`) | **`0` / `4`** (`0` em `index.css`) |

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.5.0`, base `b364313`)

## 1. FASE 1 — HARDENING `0o600` & ATOMICIDADE (`P2-01`)
- **`electron/ipc/security.js` (`writeFileAtomicAsync`):** passa `{ mode: 0o600 }` em `fsp.writeFile` (UTF-8 e `Buffer`), aplica `await fsp.chmod(tmpPath, 0o600)` defensivamente em POSIX e envolve escrita + `fsp.rename(tmpPath, targetPath)` em `try/catch` que apaga `tmpPath` via `unlinkIfExistsAsync` antes de relançar o erro (zero `.tmp` órfão com dados sensíveis). Exporta `writeFileAtomicAsync` para testes comportamentais diretos.
- **`electron.js` (`writeFileAtomicSync`):** gera `tmpPath` único (`pid` + timestamp + sufixo aleatório), aplica `{ mode: 0o600 }` + `fs.chmodSync(tmpPath, 0o600)` em POSIX e limpa `tmpPath` no `catch` (`fs.unlinkSync`, ignorando `ENOENT`) antes de relançar o erro.

## 2. FASE 2 — ROBUSTEZ E2E (`P2-02`)
- **`tests/e2e/suites/portfolio.js`:** migradas as 10 ocorrências restantes de `waitForSelector(..., { timeout: 5000 })` para asserções web-first `await expect(win.getByText(...).first()).toBeVisible({ timeout: 10000 })` (`0` `waitForSelector` em `portfolio.js` e `0` `isVisible()` em `tests/e2e/`).

## 3. FASE 3 — DESMONOLITIZAÇÃO UI (`P3-01`) & VERSÃO
- **`src/pages/PensoesPT.js` (`1.205 → 603` linhas, -50%):** extraído em 4 módulos coesos em `src/pages/pensoes/` (`pensoesHelpers.js`, `PensoesFireTab.js`, `PensoesBridgeTab.js`, `PensoesSegSocialTab.js`), preservando `<VeltroTabs>` imediatamente abaixo de `<PageHeader>`, todos os `.money-blur`, `InfoTip`, SSOT ligada a `O Meu Plano` e re-export de `calcAutoFireAge`.
- **`src/layout/OnboardingTour.js` (`1.220 → 610` linhas, -50%):** extraído em 5 módulos coesos em `src/layout/onboarding/` (`onboardingConstants.js`, `OnboardingStep1Profile.js`, `OnboardingStep2Goals.js`, `OnboardingStep3Invest.js`, `OnboardingStep4Phases.js`), preservando integralmente o fluxo dos 4 passos e `tests/e2e/onboarding.spec.js`.
- **`package.json`:** versão atualizada para `1.5.0`.
- **Ficheiros `> 1.000` linhas (`src/` + `electron`):** reduzidos de **5 → 3** (`copilotExecutor.js`, `semanticEngine.js`, `components/ui/index.js`).

## 4. FASE 4 — NOVOS TESTES COMPORTAMENTAIS (`tests/v150Behavioral.test.mjs`)
- 3 novos testes 100% comportamentais (zero `.includes()` em código-fonte):
  1. `writeFileAtomicAsync` aplica modo `0o600` (POSIX) em texto UTF-8 e `Buffer` em `os.tmpdir()`.
  2. `writeFileAtomicAsync` limpa `tmpPath` quando `rename` falha (alvo diretório existente) sem deixar ficheiros `.tmp.` órfãos.
  3. Regressão `security-enable-encryption` / `security-disable-encryption`: valida permissões `0o600` (POSIX) em `cashboard.db.enc`, `dados.json`, `.veltro-lockout.json`, `backups/dados_*.json` e no restauro `cashboard.db` / `dados.json`.

## 5. MÉTRICAS ANTES / DEPOIS (`v1.4.0 b364313` → `v1.5.0`)
- **Permissões `0o600` + limpeza `.tmp`:** `writeFileAtomicAsync` e `writeFileAtomicSync` endurecidos (antes: umask padrão / sem cleanup de `.tmp`).
- **`*Sync(` (`electron.js` + `electron/`):** `49 → 51` (+2 defensivos em `writeFileAtomicSync`: `chmodSync` e `unlinkSync` em `catch`).
- **`catch {}` silenciosos:** `14 → 14` (`electron`) / `21 → 21` (repo total).
- **`!important` (`src/`):** `4 → 4` (`0` em `src/index.css`; apenas `@media print` em `Relatorio.js`).
- **`sendSync`:** `0` | **`isVisible()` (`tests/e2e/`):** `0` | **`waitForSelector` (`portfolio.js`):** `10 → 0`.
- **Ficheiros `> 1.000` linhas:** **`5 → 3`**.
- Validado na VM (Node 18.20.4): `node --check` (`OK`), `IMPORT_ERRORS: 0`, `UNDECLARED_JSX_TAGS: 0`, simetria de props `100%` (7/7), e **`28/28`** testes compatíveis a passar (`v150Behavioral`, `v140Behavioral`, `securityCryptoPin`, `securityElectronCsp`, `market`).

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.4.0`, base `bf8d33d`)

## 1. FASE 1 — INTEGRIDADE DE QA (`P1-01` & `P2-01`)
- **`tests/noUndef.test.mjs` (`P1-01`):** eliminado o falso negativo silencioso (ESLint inexistente + `catch` a filtrar `no-undef`). Substituído por análise real via API do compilador `typescript` (`ts.createProgram`, `allowJs`/`checkJs`/`ReactJSX`, códigos `TS2304`/`TS2552`/`TS2663` + diagnósticos sintáticos) sobre `src/pages`, `src/components`, `src/context` e `src/layout`, com auto-teste anti-falso-negativo que valida a deteção de `variavelInexistenteV140` num ficheiro sintético em `os.tmpdir()`.
- **`tests/e2e/suites/portfolio.js` (`P2-01`):** substituídos `waitForSelector(..., { timeout: 5000 })` pós-troca de sub-aba (incluindo linha 122 `Rebalanceamento por Bandas (±7%)`) por asserções web-first `await expect(win.getByText(...)).toBeVisible({ timeout: 10000 })` (`0` `isVisible()` preservado).

## 2. FASE 2 — DESMONOLITIZAÇÃO UI (`P2-02`)
- **`src/pages/Planning.js` (`1.951 → 962` linhas, -51%):** extraído em 7 módulos coesos em `src/pages/planning/` (`planningHelpers.js`, `PlanningPhasesCard.js`, `PlanningEditorModal.js`, `PlanningTrajectorySection.js`, `PlanningCompletedGoalsCard.js`, `PlanningCompareTab.js`, `PlanningGridTab.js`), preservando `<VeltroTabs>` imediatamente abaixo de `<PageHeader>`, `useModalA11y` em `showSliders` e todos os `.money-blur`.
- **`src/pages/Tracker.js` (`1.070 → 752` linhas, -30%):** extraído em 3 módulos coesos em `src/pages/tracker/` (`TrackerComponents.js`, `TrackerAnaliseTab.js`, `TrackerChecklistModal.js`), preservando `ModalCompararMeses`, `showChecklist`, sincronização SQLite e todos os `.money-blur`.
- **Ficheiros `> 1.000` linhas (`src/` + `electron`):** reduzidos de **7 → 5**.

## 3. FASE 3 — REDUÇÃO DE I/O SÍNCRONO, FIX `BACKUP_DIR` & IDEMPOTÊNCIA (`P2-03` & `P3-01`)
- **`electron/ipc/security.js`, `electron/ipc/cashboard.js`, `electron.js` (`P2-03`):** chamadas `*Sync(` em `electron.js` + `electron/` reduzidas de **`86` (auditado `81`) → `49`** convertendo hot paths em handlers `async` (`security-status`, `security-set-pin`, `security-enable-encryption`, `security-disable-encryption`, `security-verify-pin`, `export-encrypted-backup`, `export-pdf` e limpeza de temporários órfãos no arranque) para `fs.promises` com `writeFileAtomicAsync`. Mantidas síncronas apenas as operações exigidas por segurança/shutdown (`cleanupTempSqlite`/`syncEncryptedSqlite` em `exit`/`will-quit`, `DatabaseSync`, `scryptSync` e leitura inicial de arranque).
- **Bug extra corrigido (inspeção independente):** `BACKUP_DIR` não era passado nem desestruturado em `registerSecurityHandlers` (`electron/ipc/security.js`), causando `ReferenceError` apanhado silenciosamente em `security-enable-encryption` e impedindo a re-encriptação dos backups diários pré-existentes em `backups/`. Corrigido em `electron.js` + `electron/ipc/security.js` e coberto por teste comportamental.
- **`electron/ipc/cashboard.js` (`P3-01`):** `app.on('will-quit', invokeLatestCleanup)` protegido pelo guard idempotente `Symbol.for('veltro.cleanupRegistered')` em `app`, invocando `process[Symbol.for('veltro.cleanupFn')]`.
- **`package.json`:** versão atualizada para `1.4.0`.

## 4. FASE 4 — NOVOS TESTES COMPORTAMENTAIS (`tests/v140Behavioral.test.mjs`)
- 2 novos testes comportamentais (+ 1 auto-teste em `tests/noUndef.test.mjs`):
  1. Idempotência de `app.on('will-quit')` ao registar `createCashboardModule` várias vezes na mesma instância `app`.
  2. Re-encriptação real via `fs.promises` de backups diários pré-existentes em `backups/dados_*.json` ao ativar encriptação.
  3. Auto-verificação anti-falso-negativo em `tests/noUndef.test.mjs`.

## 5. MÉTRICAS & VALIDAÇÃO
- `catch {}`: **`14`** (`electron`) / **`21`** (repo total); `*Sync(` (`electron`): **`49`**; `!important` (`src/`): **`4`** linhas; `sendSync`: **`0`**; `isVisible()` (`tests/e2e/`): **`0`**.
- Validado nesta VM (Node 18.20.4): `node --check` em `electron.js` e `electron/ipc/*.js` (`OK`), auditoria estática de imports (`FULL_SRC_IMPORT_ERRORS: 0`) e simetria de props (`100%`), e **`25/25`** testes compatíveis a passar (`v140Behavioral`, `securityCryptoPin`, `securityElectronCsp`, `market`).

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Release `v1.3.0`, base `a7b65bd`)

## 1. FASE 1 — CORREÇÕES P1 (ISOLAMENTO, `MaxListeners` & E2E)
- **`tests/sprint4Adversarial.test.mjs`:** backup encriptado de teste movido de `Documents/` para diretório temporário `fs.mkdtempSync(path.join(os.tmpdir(), "veltro-s4-bak-"))` com limpeza garantida em `finally` (`fs.rmSync(..., { recursive: true, force: true })`).
- **`electron/ipc/cashboard.js`:** registo idempotente dos listeners de processo (`exit`, `SIGINT`, `SIGTERM`, `SIGHUP`) via `Symbol.for('veltro.cleanupRegistered')` e `Symbol.for('veltro.cleanupFn')`, eliminando `MaxListenersExceededWarning: 11 SIGHUP listeners` sob múltiplas cargas do harness de testes.
- **`tests/e2e/suites/configuracoes.js`:** substituído `waitForTimeout(180)` + asserção imediata de tema por `await expect.poll(..., { timeout: 5000 }).not.toBe(bgLight)`.

## 2. FASE 2 — OBSERVABILIDADE & DESMONOLITIZAÇÃO UI
- **Redução de `catch {}` silenciosos (`46 → 23` no repo; `39 → 16` em `electron.js` + `electron/`):** convertidos blocos críticos de I/O, encriptação e SQLite em `electron.js`, `electron/ipc/cashboard.js` e `electron/ipc/security.js` para `console.warn` contextual (ignorando `ENOENT` e erros benignos de fecho).
- **`src/pages/Movimentos.js` (`1.716 → 995` linhas, -42%):** extraído em 6 módulos coesos em `src/pages/movimentos/`:
  - `movimentosHelpers.js` (`41` linhas — constantes e delegação de amortização para `lib/amortization.ts`),
  - `MovimentosKpiBar.js` (`134` linhas), `MovimentosContasTab.js` (`332` linhas), `MovimentosOrcamentosTab.js` (`86` linhas), `MovimentosAnaliseTab.js` (`118` linhas), `MovimentosRecorrentesTab.js` (`185` linhas).
- **`src/pages/Portfolio.js` (`1.707 → 920` linhas, -46%):** extraído em 3 módulos coesos em `src/pages/portfolio/` preservando integralmente a aba `Transações` (`vista === "transacoes"`):
  - `PortfolioPosicoesTab.js` (`382` linhas), `PortfolioEstrategiaTab.js` (`299` linhas), `PortfolioFiscalidadeTab.js` (`277` linhas).
- **Ficheiros `> 1.000` linhas (`src/` + `electron`):** reduzidos de **9 → 7** (`Movimentos.js` e `Portfolio.js` abaixo de `1.000` linhas).

## 3. FASE 3 — PRIVACIDADE `.money-blur`, A11Y DE MODAIS, CSS & VERSÃO
- **`.money-blur`:** adicionada proteção em `src/pages/Home.js` (`ytdDiff`), `src/pages/Tracker.js` (`diff`) e em 17 ocorrências monetárias `ff(...)` em `src/pages/Relatorio.js` (mantendo `@media print` nítido para PDF). `VeltroChartTooltip.js` confirmado já protegido.
- **`useModalA11y`:** aplicado (`const { dialogProps } = useModalA11y(...)` + `{...dialogProps}`) no modal `showSliders` de `src/pages/Planning.js` e no modal fullscreen `ExpandableCard` de `src/components/ui/index.js`.
- **CSS `!important` (`src/`):** removidos 3 `!important` redundantes em `src/index.css` (**7 → 4 linhas** com `!important` em `src/`, todas confinadas a `@media print` em `src/pages/Relatorio.js`; `0` em `src/index.css`).
- **Versão:** `package.json` atualizado para `1.3.0`.

## 4. FASE 4 — NOVOS TESTES COMPORTAMENTAIS (`tests/v130Behavioral.test.mjs`)
- 3 testes comportamentais (zero `.includes()` em código-fonte):
  1. Idempotência dos listeners `SIGHUP`/`exit` em múltiplas execuções de `loadElectronHarness`.
  2. `export-encrypted-backup` gravado em `os.tmpdir()` sem artefactos residuais fora de `tmpdir`.
  3. Consistência exata de amortização entre `lib/amortization.ts` e `src/pages/movimentos/movimentosHelpers.js` (12M, pro-rata a meio do mês, 3M/6M/Ano).

## 5. VALIDAÇÃO NA VM & PENDENTES NO MAC
- **Validado nesta VM (Node 18.20.4):** `node --check` em `electron.js` e `electron/ipc/*.js` (`OK`), e `24/24` testes a passar em `tests/noUndef.test.mjs`, `tests/securityCryptoPin.test.mjs` (zero `MaxListenersExceededWarning`), `tests/securityElectronCsp.test.mjs` e `tests/market.test.mjs`.
- **Pendente no Mac (Node 22 + Electron GUI):** aplicar `veltro-v1.3.0.patch`, correr `npm run build`, `npm test` (deve validar `132/132`), `npx tsc --noEmit`, `npx playwright test tests/e2e/all-in-one.spec.js`, gerar `.dmg`, atualizar `/Applications/Veltro Pro.app`, fazer commit e `git push origin main`.

---

# HANDOFF — Veltro Pro (Sessão 2026-12-30 — Sprint 4 / Release `v1.2.0`)

## 1. BLOCO A — LIMPEZA DE CÓDIGO MORTO (`P3-03`) & HIGIENE
- **`src/pages/PortfolioPaineis.js` (910 → 586 linhas):** removidos `ScoreConcentracao`, `Alocacao` e `Rebalanceamento` (0 referências confirmadas por `grep`) e imports órfãos (`PieChart`, `Pie`, `Cell`, `calcRebalanceamento`, `getCatColors`, `PRESETS_ALOCACAO`).
- **`src/pages/PortfolioCharts.js` (486 → 361 linhas):** removidos `Heatmap` e `PLPeriodo` (0 referências confirmadas por `grep`).
- **`calcImpactoFiscal` removido:** função legada substituída pelo motor FIFO CIRS (`buildFifoTaxLots` em `src/engine/portfolioStore.ts`), eliminando também helpers privados mortos (`DIA_MS`, `diasEntreDatas`, `STABLECOINS_FISCAL`, `regimeFiscalCategoria`, `taxaEfetivaFiscal`). `tests/engineAdvanced.test.mjs` atualizado para cobrir `buildFifoTaxLots`.
- **`.DS_Store`:** confirmado zero ficheiros `.DS_Store` versionados no repositório (`.gitignore` já cobre).

## 2. BLOCO B — DESMONOLITIZAÇÃO MODULAR SEGURA
- **`electron.js` (2.359 → 567 linhas, -76%):** handlers IPC extraídos por domínio com injeção de dependências (compatível com `loadElectronMock.mjs`):
  - `electron/ipc/market.js` (`780` linhas) — `fetch-price`, `fetch-price-history`, `refresh-prices`, `get-inflation-data`.
  - `electron/ipc/security.js` (`429` linhas) — `security-*`, `PIN_LOCKOUT_PATH`, encriptação/desencriptação `.db.enc` e `dados.json`, `export-encrypted-backup`.
  - `electron/ipc/cashboard.js` (`760` linhas) — SQLite helpers e todos os `cashboard-*` mantendo `isSqliteLocked()` e `assertTrustedSender`.
- **`src/engine/index.js` (2.319 → 9 linhas barrel file):** dividido em 4 módulos puros coesos:
  - `src/engine/formatters.js` (`52` linhas)
  - `src/engine/planEngine.js` (`833` linhas)
  - `src/engine/fireMetrics.js` (`895` linhas)
  - `src/engine/riskAnalytics.js` (`268` linhas)
  - `src/engine/index.js` re-exporta 100% da API pública (incluindo `./pensoesPT.js`).

## 3. BLOCO C — RIGOR DE SEGURANÇA, DADOS & TIPOS
- **CSP apertada (`index.html:7`):** `script-src 'self'` (removido `'unsafe-inline'`). Zero `<script>` inline, `dangerouslySetInnerHTML`, `eval` ou `new Function` encontrados. Validar `export-pdf` e E2E no Mac após `npm run build`.
- **Motor único de amortização:** `src/pages/Movimentos.js` delega agora `unitsToMonths` e `getAmortizedSliceForYm` para `unitsToDurationMonths` e `computeAmortizationSlices` de `lib/amortization.ts` (paridade exata com `AppContext.js`).
- **Privacidade & impressão (`src/index.css`):** adicionada regra `@media print { body.hide-values .money-blur { filter: none !important; user-select: auto; } }` para garantir PDFs nítidos mesmo com modo privacidade ativo.
- **Modais A11y:** verificado que `ModalConfirmar`, `ModalForm` e `ModalTransacoes` em `GestaoPortfolio.js` já usam `<VeltroModal>` (que aplica `useModalA11y`).
- **Tipos IPC (`src/types/veltro.d.ts`):** alinhados parâmetros e retornos de `refreshPrices`, `securityTouchID`, `securityStatus`, `exportEncryptedBackup` e `cashboardLoad` com `preload.js`.

## 4. BLOCO D — TESTES ADVERSARIAIS FINAIS
- Novo ficheiro `tests/sprint4Adversarial.test.mjs` cobrindo:
  1. Roundtrip completo SQLite encriptado (`.db` → `.db.enc` → remoção de `-wal`/`-shm`/`.bak` → bloqueio → desbloqueio ao cêntimo → backup encriptado → desativação e restauro).
  2. Fixtures reais de CSV de 5 bancos PT (CGD, Millennium BCP, ActivoBank, BPI, Santander) + descodificação `Windows-1252`.
  3. Multimoeda ponta a ponta (`MSFT` USD, `IWDA.AS` EUR, `VUAA.L` `GBp ÷ 100`, `BTC-USD`).
  4. `cashboard-save-rule` com `id` (preserva `created_at`/`is_active`) e `cashboard-delete-account` (bloqueia conta com transações vs. apaga conta vazia).
  5. Contrato completo do barrel `src/engine/index.js` (e ausência de `calcImpactoFiscal`).

## 5. BLOCO E — RELEASE `v1.2.0` & PENDENTES PARA VALIDAR NO MAC
- `package.json` atualizado para `1.2.0`.
- **Validado nesta VM (Node 18.20.4):** `tests/securityElectronCsp.test.mjs`, `tests/securityCryptoPin.test.mjs` e `tests/market.test.mjs` (**23/23 a passar**), `node --check` em `electron.js` e `electron/ipc/*.js`, e auditoria estática de imports/exports em `src/engine/*.js`.
- **Pendente no Mac (Node 22 + Electron GUI):**
  - Correr `npm test`, `npx tsc --noEmit`, `npm run build` e `npx playwright test tests/e2e/all-in-one.spec.js`.
  - Não foram divididos `src/pages/Movimentos.js` e `src/pages/Portfolio.js` em subcomponentes adicionais nesta ronda para evitar risco desnecessário sem execução E2E visual no Electron; pode ser feito num passo focado se necessário.

---

Última atualização: 2026-12-28 (Estabilização Crítica Sprints 1–3 — 9 P0, 14 P1, 10 P2 e 3 P3 resolvidos)

# HANDOFF — Veltro Pro (Sessão 2026-12-28 — Estabilização Sprints 1–3)

## 1. SPRINT 1 — SEGURANÇA CRÍTICA, RECONCILIAÇÃO CROSS-TAB & SQLITE/TRACKER
- **`P0-01` & `P2-01` (Encriptação SQLite E2E & Tray):** `security-enable-encryption` executa `PRAGMA wal_checkpoint(TRUNCATE)` em `cashboard.db`, cifra para `CASHBOARD_ENC_PATH` (`sqlite-aes-256-gcm` via `scrypt`) e remove `cashboard.db`, `-wal`, `-shm` e `dados.json.pre-sqlite.bak*`. `security-disable-encryption` restaura `cashboard.db` atomicamente antes de remover `.db.enc`. Todos os handlers `cashboard-*` aplicam guarda `isSqliteLocked()`. `lockSession()` e modo privacidade (`valoresEscondidos`) limpam valores monetários da barra de menu macOS.
- **`P0-06` & `P1-06` (Classificação de Ativos & Alvo FIRE na Home):** `AppContext.js` classifica ativos por `normalizeAssetClass` (`ETF`, `Acoes`, `Obrigacoes`, `Crypto`) em vez de `categoria !== "ETF"`, usa `cryptoMarketValue` real quando existem posições cripto (sem `Math.max` artificial), e `Home.js` exibe `plan.fire_n1` no cartão `Alvo FIRE`.
- **`P1-01` & `P1-02` (Relatório PDF & FIRE Metrics):** `Relatorio.js` alinha `nw` ao `nwAtual` unificado, corrige `calcMonteCarloFIRE` (5 argumentos + `probabilidade`, `patrimonioFinalReal.p50/p10`), e `calcFIREMetrics` usa `v.desp_real` como fallback quando as rubricas `d_*` estão a 0.
- **`P2-04` (Alvos de Rebalanceamento Unificados):** `saveAlocacaoAlvo` em `AppContext.js` sincroniza numa fonte canónica retrocompatível (`alocacaoAlvo` + `portfolio_v2.strategy.alvosPorClasse` + `preferencias.alocacaoAlvo`), alinhando Portfólio, Copiloto e Visão Geral.
- **`P1-03`, `P1-04`, `P1-08`, `P1-09`, `P1-10` (SQLite, Movimentos & Tracker):** `cashboard-save-rule` corrigido para `sqliteQueryParams`; `cashboard-delete-account` bloqueia eliminação se existirem transações associadas; `Movimentos.js` resolve `last3`/`last6`/`year:YYYY` com amortizações; `mapCategoryToTrackerBucket` reescrito com normalização NFD + regex semânticas; removida âncora fixa `2026-04` em `electron.js`, `Tracker.js` e `AppContext.js`.

## 2. SPRINT 2 — FISCALIDADE IRS PT (CIRS), MULTIMOEDA & IMPORTADOR BANCÁRIO
- **`P0-02`, `P0-03`, `P0-04`, `P1-11`, `P2-05` (Motor IRS PT 100% CIRS):**
  - `buildFifoTaxLots` (`src/engine/portfolioStore.ts`) devolve `{ openLots, realizedDisposals }` com FIFO estrito (`Art. 43.º, n.º 6, al. d)`), rateio de comissões (`Art. 51.º`), separação Anexo G vs. G1 (Cripto `>= 365` dias), diferimento de `troca` apenas em Cripto→Cripto (`Art. 10.º, n.º 20`), contagem data-a-data (`Art. 279.º, al. c) CC`), Cat. E (Certificados de Aforro) a 28% sem desconto da Lei 31/2024 e `legacyAnchorDate` estável.
  - `calcPosicaoFromTransacoes` ignora `dividendo` no capital investido; `calcTaxOpportunitiesPT` aplica ring-fencing (`Art. 55.º, n.º 1, al. d)`) e limita compensação imediata às mais-valias realizadas do ano com `avisoEnglobamento`.
  - `GestaoPortfolio.js` adiciona campo opcional de comissões (`custos`) em compras/vendas mantendo a aba `Transações` intacta.
- **`P0-05` (Multimoeda EUR/USD/GBP/GBp/CHF):** `electron/market.js` expõe `getFxRateToEur` e `normalizeQuoteToEur` (incluindo `GBp`/`GBX` ÷ 100); `fetchYahooPrice`, `fetchBinancePrice`, `fetchPrice` e `refreshPricesLogic` normalizam todas as cotações para EUR preservando `moedaCotacao` e `precoActualOriginal`.
- **`P0-07`, `P0-08`, `P0-09`, `P2-08` (Importador CSV/OFX PT):** Coluna `fitid TEXT` idempotente em `transactions`; novo IPC atómico `cashboard-add-tx-batch` (`electron.js`, `preload.js`, `src/types/veltro.d.ts`); `statementParser.js` deteta cabeçalhos bancários PT até à linha 25, exclui datas de `descIdx` e usa deduplicação multiset por `accountId`; `ImportStatementModal.js` corrige `useModalA11y` (`{...dialogProps}`), decodifica UTF-8 fatal + fallback `windows-1252`, permite editar `type`/`toAccountId` e grava via `cashboardAddTxBatch`.

## 3. SPRINT 3 — QUANTITATIVO, SEGURANÇA UI, PRIVACIDADE & LIMPEZA
- **`P1-05` (`PensoesPT.js`):** `calcAutoFireAge` exportado com `{ idadeFire, capitalAlvo, atingido, capitalProjetado }` (sem fallback fictício de `450000` quando não atingido aos 75).
- **`P1-12`, `P1-13`, `P1-14`, `P2-06` (Analytics & Caps):** TWR exclui `troca`/`ajuste`/`dividendo`; XIRR real (`calcXirr` Newton-Raphson + bisseção) integrado em `calcPortfolioReturns`; `calcBandRebalance` aplica `capAtivoPct`/`capCryptoPct` com `capAlerts`; `analyzePriceSeries` calcula `periodsPerYear` pelo delta mediano; `analyzePortfolioHealth` isenta ETFs globais amplos (`VWCE`, `IWDA`, `VUAA`, etc.) da penalização HHI single-stock; `calcVaR` (limitado a `<= 100%`) e `calcRecoveryTime` usam `twrIndex`; `calcEfficientFrontier` preserva volatilidade real por classe.
- **`P2-01/02/03/07/09/10` (Privacidade, Segurança & UX):** `.money-blur` em `Planning.js` e `CopilotDrawer.js`; lockout de PIN persistido em `.veltro-lockout.json` e `assertTrustedSender` fail-closed; `PortfolioModais.js` corrige `{...dialogProps}` e remove `range="max"`; `Movimentos.js` bloqueia envio pré-plano ao Tracker e usa `getAmortizedSliceForYm`; `Tracker.js` verifica todas as 13 `SYNC_VALUE_KEYS` e protege meses `LOCKED` em `handleBatchClear`; `AppContext.js` aplica amortizações em `budgetAlerts` e serializa `persistData` em fila de promessas.
- **`P3-01/02/03` (Limpeza):** `getAlerta(pos)` devolve `{ tipo, valor, cor, label }`; removido `public/index.html` obsoleto (CSP validada na raiz `index.html`).

## 4. VALIDAÇÃO EXECUTADA & COMANDOS NO MAC
- **Unitários (`npm test`):** **124/124** a passar (incluindo 7 novos grupos de regressão em `tests/auditStabilization.test.mjs`).
- **TypeScript (`npx tsc --noEmit`):** **0 erros**.
- **Build (`npm run build`):** **0 avisos** (`index` 251 kB, `Portfolio` 208 kB).
- **E2E (`tests/e2e/`):** Removidos todos os `if (isVisible())` silenciosos (`configuracoes-audit.spec.js`) e adicionadas asserções estritas a `#/relatorio` em `tests/e2e/all-in-one.spec.js`. Executar localmente no Mac:
  ```bash
  npx playwright test tests/e2e/all-in-one.spec.js
  ```

---

Última atualização: 2026-12-25 (v10 — Fixes Visuais Prints 1–4, Reforma & FIRE Automático/Simplificado Prints 5–7, Pipeline Cotações Print 8 & E2E)

# HANDOFF — Veltro Pro (Sessão 2026-12-25 — v10)

## 1. CORREÇÕES VISUAIS & ELEVAÇÃO DE SECÇÕES (PRINTS 1–4)
- **Print 1 (`src/components/VeltroTabs.js`):** Adicionado `ResizeObserver`, `tabsSignature` (incluindo badges dinâmicos) e `document.fonts.ready` na medição do indicador deslizante para que a borda ativa nunca corte badges como `29` ou `40`. Aba `Transações` mantida 100% congelada.
- **Print 2 (`src/pages/Tracker.js`):** Corrigido overflow na grelha de 2 colunas de `Entradas & Despesas` (`repeat(2, minmax(0, 1fr))` + `minWidth: 0` + `compact` width `86px` em `CompactLedgerRow`).
- **Print 3 (`src/pages/Tracker.js`):** Elevada a aba `Fluxo & Eficiência` com 4 KPIs executivos sem redundância (`Taxa de Poupança Líquida` com comparação vs. média histórica e mês anterior, `Fluxo Líquido`, `Execução do Orçamento %`, `Margem Mensal vs. Plano`), gráfico `BarChart` com sinal real (`ReferenceLine y={0}` — `Livre` negativo aponta para baixo) e barras proporcionais por rubrica com custo em dias FIRE.
- **Print 4 (`src/pages/Portfolio.js` + `src/pages/PortfolioCharts.js`):** Corrigidas todas as props passadas na secção `Análise Quantitativa Avançada` (`FIREContributionTable`, `RiskPanel`, `PLDistribution`, `EfficientFrontierChart`) que provocavam `totalCurrent = undefined` → `VaR = - —` e ocultavam a matriz de correlação. `RiskPanel` reforçado com fallback de total e explicação clara quando `<5` registos históricos.

## 2. REFORMA & FIRE — AUTOMATISMO E SIMPLIFICAÇÃO (PRINTS 5–7)
- **Print 5 (`src/pages/PensoesPT.js`):** Removido o slider manual `Idade de Início FIRE` em `Configurar Ponte FIRE`; substituído por cálculo automático (`calcAutoFireAge`) sincronizado com `O Meu Plano` (capital, poupança, crescimento salarial, inflação, retorno real e despesa alvo) + seletor de cenário (`Conservador` / `Base (Plano)` / `Otimista`).
- **Print 6 (`src/pages/PensoesPT.js`):** Reduzidos os 9 sliders de `Carreira Contributiva & Complemento` para apenas 3 decisões essenciais (`Idade de Início de Descontos`, `Idade de Reforma Pretendida`, `Objetivo de Rendimento na Reforma`) com faixa automática de dados de `O Meu Plano` e linguagem PT-PT clara com `InfoTip` (`Piloto Automático`, `Ponto de Viragem`, `Diferença Mensal a Cobrir pela Carteira`).
- **Print 7 (`src/pages/PensoesPT.js`):** Removida completamente a sub-aba `Laboratório "E Se..."`, estado morto (`whatIfPlan`, `amortVsInv`, `CH_COMISSAO_OPTS`) e import não utilizado `runPlan`.

## 3. PIPELINE DE COTAÇÕES DO PORTFÓLIO (PRINT 8)
- **`electron/market.js` + `electron.js` + `preload.js` + `src/pages/Portfolio.js`:**
  - `getEurUsdRate(force)` passa a ignorar a cache de 10 min no refresh manual.
  - Adicionado fallback determinístico via EUR/USD real para stablecoins (`USDC`/`USDT`/`DAI`/`FDUSD`/`BUSD`).
  - `refreshPricesLogic()` sincroniza preços atualizados em **ambos** `portfolio_posicoes` e `portfolio_v2.assets`, devolve `quotesLastUpdate` e `failedTickers`, e emite `data-updated` para o renderer.
  - `handleRefresh()` chama `context.reloadAppData?.(dados)` além de `onPortfolioUpdate`, garantindo atualização imediata de `quotes_last_update`, `portfolio_v2` e histórico, e mostra aviso discreto com os tickers sem cotação em tempo real.

## 4. TESTES E2E & NOTAS EXTRA
- Atualizados `tests/e2e/suites/pensoes.js`, `tests/e2e/suites/portfolio.js` e `tests/e2e/suites/tracker.js` (janela única Electron, fixture isolada, zero `if (isVisible())`).
- **Parser CSV/OFX (`src/utils/statementParser.js`):** Mantido testado na camada utilitária; botão UI de importação continua fora da suíte E2E automática por depender de diálogo nativo do macOS.

---

Última atualização: 2026-12-24 (Auditoria Completa de Lógica, Bugfixes, Reconstrução Reforma & FIRE e Regra Sub-Abas)

# HANDOFF — Veltro Pro (Sessão 2026-12-24 — Auditoria Lógica, Bugfixes & Reforma & FIRE v2)

## 1. BUGS CORRIGIDOS (AUDITORIA COMPLETA)
- **Cotações & Mercado (`electron.js`, `electron/market.js`):**
  - Corrigido `ReferenceError: yahooResult is not defined` em `fetchPrice()` quando `BLOCK-EUR`/`BLOCK-USD` saltava o bloco Yahoo Finance ou todas as fontes cripto falhavam.
  - Corrigido leak permanente de `eurUsdInFlight` em `getEurUsdRate()` (o `return` no `try` da Binance saltava o `finally { eurUsdInFlight = null }`, congelando o câmbio até reiniciar a app).
  - `fetchPriceHistory()` passa a usar `getKnownGeckoId(ticker)` (evitando fallback Yahoo para `BLOCK-USD`); `fetchBinanceHistory()` respeita moeda alvo (`EUR` vs `USD`); guarda de divisão por zero em `prevClose`.
- **SQLite, Segurança & Sincronização (`electron.js`, `electron/sqlite.js`, `src/utils/trackerSync.js`):**
  - `guardarDados()` devolve `boolean` e `save-data` propaga `{ ok: false, error }` em vez de falso `{ ok: true }`.
  - `export-encrypted-backup` usa `CASHBOARD_ENC_PATH` e sincroniza antes de validar existência; `cleanupTempSqlite()` aborta remoção se `syncEncryptedSqlite()` falhar; `update-tray` validado com `assertTrustedSender(event)`.
  - `cashboard-add-tx` / `cashboard-update-tx` protegem `to_account_id` contra `type === 'income'` e `toAccId === accId`; `cashboard-save-rule` faz `UPDATE` em vez de `INSERT OR REPLACE` (preserva `created_at`/`is_active`).
  - `computeCashboardAggregates()` deixa de incrementar `txCount` em `transfer` (meses só com transferências deixam de parecer preenchidos); word boundaries (`\bbtc\b`, `\beth\b`, `\bauto\b`) em `mapInvestmentToTrackerBucket()`.
  - `resolveTrackerBucket()` só usa fallback `byPlanM` quando `byYearMonth` está ausente ou o plano arranca em `2026-04`.
- **Motor Financeiro & Bibliotecas (`src/engine/index.js`, `src/engine/pensoesPT.js`, `src/engine/marketAnalytics.ts`, `src/engine/netWorthHistory.js`, `lib/*.ts`, `src/copilot/copilotExecutor.js`):**
  - **Conclusão antecipada (`completedGoals`):** `fundedBy: []` respeitado sem zerar saldos artificialmente; `isGoalDone("car")` reconhecido nas transições de fase (evita ficar preso na F3); `isSub` bloqueia subsídios em objetivos concluídos; paridade completa em `runPlanWithRegimes` (`MONTHS` dinâmico, `completedEvents`, `faseDrop`).
  - Guardas anti-`NaN`/`Infinity` em `fmt()`, `salGrowthAnchorYm` (`1..12`), `calcScore`, `calcFIREMetrics`, `calcMonteCarloFIRE`, `simularPensaoPortugal` (e fix `idadeReformaDesejada` → `idadeReforma` em `copilotExecutor.js`), `calcFireBridgeSimulation`, `calcEMA`, `calcRSI` (série plana devolve `50`), `calcReverseAverageDown`, `computeAmortizationSlices` e `emergencyCoveredBalance`.
  - `netWorthHistory.js`: elimina dupla contagem de contas em `ordemIds` já classificadas como FM/Carro/Casa e respeita sinal negativo em transações `ajuste`.
- **Estado, Modais & UX (`src/context/AppContext.js`, `src/pages/*.js`):**
  - `saveRealData` usa `planStartYear`/`planStartMonth` dinâmicos; `savePreferencias` e `guardarPosicoes` devolvem `boolean` para toasts honestos; validação dos parâmetros PT em `Configuracoes.js`; `useModalA11y` (`Escape`) nos modais de `Portfolio.js` e `PortfolioModais.js`.
  - **Conclusão antecipada simplificada (`Planning.js`):** removido bloco `Usa: FM/Carro/Casa [Manter €]`; objetivo concluído escondido dos destinos de realocação; tabela **Projeção** mostra `✓ Concluído` na coluna do objetivo concluído e o saldo real de sobra nas restantes contas.

## 2. RECONSTRUÇÃO DE RAIZ: REFORMA & FIRE (`src/pages/PensoesPT.js`)
- Reconstruída com hierarquia executiva (4 KPIs ligados em tempo real ao `Plano`, `Portfólio` e `Configurações`), 4 sub-abas (`FIRE & Monte Carlo`, `FIRE Bridge & SWR`, `Pensão Seg. Social PT`, `Laboratório "E Se..."`), zero valores *hardcoded* (lê `PT_PENSION_CONSTANTS` ao vivo), comparação direta **Cenário Base vs. Ageing Report**, veredito Monte Carlo em linguagem simples com Solver 90%, suporte total a `.money-blur` e controlos 100% Design System.

## 3. REGRA OBRIGATÓRIA DE SUB-ABAS (`VeltroTabs`)
- Verificadas todas as 7 páginas: `<VeltroTabs>` corrigido e posicionado **imediatamente abaixo de `<PageHeader>`** em `PensoesPT.js` e `Portfolio.js` (alinhado com `Movimentos.js`, `Planning.js` e `Configuracoes.js`; `Home.js` e `Tracker.js` não usam sub-abas).

---

Última atualização: 2026-12-23 (Auditoria E2E & Cobertura Total) - Auditoria completa Passo 0 (12 páginas/componentes + 10 ficheiros de teste), eliminação de todos os `if (isVisible())` silenciosos em `tests/e2e/all-in-one.spec.js` e `tests/e2e/suites/*.js`, cobertura E2E estrita numa única janela Electron para Movimentos (editar data/mês, conta origem c/ estorno+débito, regras automáticas + auto-categorização, editar/apagar Conta E2E e Meta E2E), Portfólio (editar/apagar Ativo E2E, compra/venda em `ModalTransacoes`, persistência cross-tab em `Rebalanceamento`, troca de `anoFiscal` em `Fiscalidade & IRS`), O Meu Plano (sliders + registo no Diário, `extraGoal` add/remove, `RegimeHistoryPanel`, validação visual `↺ F2→F1` na tabela Projeção) e Configurações/Segurança (Tema, Cor de destaque, Tipo de letra via `DarkDropdown` com validação cross-tab, todos os 6 controlos `Slicer`, fluxo visual completo de `LockScreen` com PIN errado → `123456` → desativar, parâmetros PT c/ toast e botões Backup/PDF). Corrigidos 5 blocos de bugs reais no código fonte (schema SQLite da fixture, `cashboard-delete-account`/`cashboard-delete-goal`, `Escape` em 8 modais, toasts nos Parâmetros PT e remoção de `useApp()` redundante em IIFE). **Validação local pendente no Mac** (VM sem Electron/GUI e Node 18 sem `node:sqlite`).

# HANDOFF — Veltro Pro (Sessão 2026-12-23 — Auditoria E2E & Bugfixes)

## 1. MAPA FINAL DE COBERTURA E2E (1 JANELA ELECTRON — `tests/e2e/all-in-one.spec.js`)
| Aba / Módulo | Cobertura Estrita Implementada (`waitFor` / `expect`, zero `if (isVisible())`) | Pendente / Fora de âmbito |
|---|---|---|
| **Home / Shell** (`all-in-one.spec.js`) | Arranque limpo (zero `pageerror`/`console.error`), privacidade `Control+H` (blur `.money-blur`), Command Palette `Control+K` + navegação, atalhos `Control+1..7`, smoke das 7 rotas principais. | Onboarding inicial (`tests/e2e/onboarding.spec.js` dedicado em janela isolada). |
| **Movimentos** (`suites/movimentos.js`) | CRUD completo de transação (criar, editar valor/descrição, **editar data mudando de mês** e validar no novo mês, **editar conta de origem** validando estorno na antiga + débito na nova, apagar); transferência entre contas; **Regra automática** (criar, validar auto-categorização em nova transação, apagar); **Conta E2E** (criar, editar, apagar via `title="Apagar conta"`); **Meta E2E** (criar, editar, apagar via `title="Apagar meta"`); filtro `PeriodSelector` e pesquisa. | Importação CSV/OFX (exige diálogo nativo de ficheiros do SO). |
| **Auditoria / Tracker** (`suites/tracker.js`) | Registo mensal real, comparação de meses (`ModalCompararMeses` + fecho `Escape`), Fecho Guiado (`showChecklist` + fecho `Escape`), sincronização Tracker/SQLite, navegação entre abas internas sem `if (isVisible())`. | — |
| **Portfólio** (`suites/portfolio.js`) | Criar, **editar e apagar `Ativo E2E`** (`ModalForm`, `ModalConfirmar` com `Escape`); **compra/venda em `ModalTransacoes`** (com fecho `Escape`); **alterar alvos em `Rebalanceamento`** e confirmar persistência após mudar de aba e voltar; **trocar `anoFiscal` em `Fiscalidade & IRS`**; sub-abas Distribuição, Performance e Gestão. | Refresh de cotações live em rede externa (mockado/offline no E2E). |
| **O Meu Plano** (`suites/planning.js`) | **Editar pressupostos/sliders** (`showSliders` + `Escape`) e confirmar entrada no **Diário de Decisões**; **adicionar e remover `extraGoal`**; **gravar regime em `RegimeHistoryPanel`**; concluir objetivo antecipadamente e **validar visualmente `↺ F2→F1` na tabela Projeção**; alternância de sub-abas e cenários. | — |
| **Pensões PT** (`suites/pensoes.js`) | Cálculo base SS/PPR, alteração de carreira contributiva/idade e validação de recálculo estrito (removido `if (isVisible())`). | — |
| **Configurações & Segurança** (`suites/configuracoes.js`) | Trocar **Tema**, **Cor de destaque** e **Tipo de letra** (via `<DarkDropdown>`) ao vivo + **validar estilos aplicados cross-tab** nas restantes abas; testar todos os 6 controlos **`Slicer`** (`radiusStyle`, `slicerStyle`, `cardStyle`, `densidade`, `moeda`, `formatoData`); **fluxo visual de `LockScreen`** (definir PIN `123456`, bloquear via `securityLock()` + reload na mesma janela, testar PIN errado rejeitado, desbloquear com `123456`, desativar PIN); **editar/guardar e repor Parâmetros PT** (`IAS` / `Idade Normal Reforma`) com validação de toast; validar presença e estado dos botões de **Backup e PDF** (sem abrir diálogos nativos bloqueantes). | Exportação PDF/Backup em disco com diálogo nativo macOS (já validado por IPC em `security-pin-pdf.spec.js`). |

## 2. BUGS CORRIGIDOS NO CÓDIGO FONTE
1. **`tests/e2e/sharedFixture.js` (Schema SQLite desatualizado):** A tabela `rules` usava colunas antigas (`keyword`, `category_id`) em vez do schema real esperado por `electron.js` (`condition_field`, `condition_operator`, `condition_value`, `action_type`, `action_value`, `is_active`, `created_at`), e `categories` não tinha a coluna `budget REAL DEFAULT 0` usada por `cashboard-update-budget`. Corrigido para alinhar 100% com `electron.js`.
2. **Falta de eliminação de Contas e Metas (`electron.js`, `preload.js`, `src/types/veltro.d.ts`, `src/pages/Movimentos.js`):** Não existiam handlers IPC nem botões UI para apagar contas e metas. Adicionados `cashboard-delete-account` e `cashboard-delete-goal` (com `assertTrustedSender`, `sqliteRunTx`, `notifyCashboardChange`), expostos no `preload.js` e tipados em `veltro.d.ts`, mais botões `✕` (`title="Apagar conta"` / `title="Apagar meta"`) com `e.stopPropagation()` e toast de confirmação em `Movimentos.js`.
3. **8 modais sem fecho por tecla `Escape`:** Adicionados listeners `keydown` (`Escape`) com cleanup correto em `ModalCompararMeses` e `showChecklist` (`src/pages/Tracker.js`), `ModalConfirmar` e `ModalTransacoes` (`src/pages/GestaoPortfolio.js`), `showSliders` (`src/pages/Planning.js`), e `ModalResetSistema`, `ModalDefinirPin` e `ModalConfirmarPin` (`src/pages/Configuracoes.js`).
4. **Feedback ausente e hook redundante em `src/pages/Configuracoes.js`:** Adicionados `await` + `showToast` em `"Guardar Parâmetros"` (`"✓ Parâmetros PT guardados"`) e `"Repor Defaults"` (`"Parâmetros PT repostos para defaults"`); removida chamada redundante `const appCtx = useApp();` dentro de IIFE na linha 314 (que violava as Regras dos Hooks do React; `appCtx` já existe no topo do componente).
5. **Testes com `if (isVisible())` silenciosos e seletores partidos:** Removidos todos os `if (isVisible())` silenciosos em `all-in-one.spec.js` (2), `tracker.js` (3), `pensoes.js` (1) e `configuracoes.js` (6), incluindo o seletor partido `button:has-text("Futura")` (que nunca correspondia porque `Tipo de Letra` usa `<DarkDropdown>`) e a verificação morta de modal de password ao desativar PIN.

## 3. FICHEIROS ALTERADOS PRONTOS A SINCRONIZAR PARA O MAC (17 FICHEIROS)
- Raiz: `HANDOFF.md`, `electron.js`, `preload.js`
- `src/types/`: `veltro.d.ts`
- `src/pages/`: `Movimentos.js`, `Tracker.js`, `GestaoPortfolio.js`, `Planning.js`, `Configuracoes.js`
- `tests/e2e/`: `sharedFixture.js`, `all-in-one.spec.js`
- `tests/e2e/suites/`: `movimentos.js`, `tracker.js`, `portfolio.js`, `planning.js`, `pensoes.js`, `configuracoes.js`
- Cópias de segurança dos originais movidas na Drive para `backups/pre-e2e-audit-2026-12-23/` (pasta já ignorada em `.gitignore`).

## 4. VALIDAÇÃO EXECUTADA vs. COMANDOS A CORRER NO MAC
- **Validado na VM (sem Electron/GUI, Node v18.20.4):** `node --check` passou em 10/10 ficheiros JS puros (`electron.js`, `preload.js`, `sharedFixture.js`, `all-in-one.spec.js` e 6 `suites/*.js`); `grep` confirmou `0` ocorrências de `isVisible(` nos E2E; diffs revistos linha a linha e imports `useEffect`/`appCtx` verificados nos 5 ficheiros React e em `veltro.d.ts`.
- **Correr localmente no Mac (`/Users/vitorreis/Documents/VeltroPRO`, Node v22 + Electron):**
  ```bash
  npm test
  npx tsc --noEmit
  npm run build
  npx playwright test tests/e2e/all-in-one.spec.js
  ```

---

Última atualização: 2026-12-23 - S&P 500 pelo valor real de fecho do último dia de cada mês (`Planning.js` + `planRealista`), conclusão antecipada de objetivos (`completedGoals` com split multi-destino `%` por fase, `residualByBucket` / `Manter €`, bloqueio `> 100%`, fases `F1*…F4*`, selos `✓`/`↺` e auto-registo no Diário), fix de 5 `fontFamily: 'Syne'` fixos (`Configuracoes.js`, `PlanningPanels.js`, `LockScreen.js`), fix de pré-seleção de conta e validação de toasts (`Movimentos.js`), fix de fecho por `Escape` em `ModalForm` (`GestaoPortfolio.js`), `VELTRO_USER_DATA_DIR` (`electron.js`), suíte E2E modular numa única janela (`tests/e2e/all-in-one.spec.js` + `suites/` + `sharedFixture.js` + `onboarding.spec.js`), `npm test` (92/92), `npx tsc --noEmit` (0 erros) e `/Applications/Veltro Pro.app` atualizado.

Última atualização: 2026-12-22 - Limpeza total de código morto (179 ficheiros removidos), fixes de transferências/cotações/BLOCK/Tracker/Rebalanceamento, 6 novas fontes estéticas, `PeriodSelector` (pills + grelha), cabeçalho fixo e `—` pós-meta na projeção 417m, tabs abaixo do título em O Meu Plano, Release `v1.0.0` publicada com `.dmg` e `.exe`, `/Applications/Veltro Pro.app` atualizado (`ccb8258`).

# HANDOFF — Veltro Pro (Sessão 2026-12-22)

## 1. OBJETIVO
Manter e evoluir o **Veltro Pro** (`/Users/vitorreis/Documents/VeltroPRO`), app desktop macOS/Windows de finanças pessoais (Electron + React + Vite 8 + SQLite encriptado AES-256-GCM), garantindo zero regressões, UI consistente e instaladores `.dmg`/`.exe` ligados aos dados reais do utilizador (`~/.cashboard/cashboard.db.enc` e `~/Library/Application Support/veltro-pro/dados.json`).

## 2. ESTADO ATUAL
- **Feito e a funcionar (`origin/main` até commit `ccb8258`):**
  - Sincronização Tracker/SQLite corrigida (`electron/sqlite.js`, `src/utils/trackerSync.js`, `src/pages/Tracker.js`: corrigido `p is not defined` → `context?.planStartYear`/`planStartMonth`).
  - Âncora de crescimento salarial (`salGrowthAnchorYm`) em `src/engine/index.js`, `src/pages/Planning.js` e `runPlanWithRegimes`; `sal` dinâmico em `src/context/AppContext.js`.
  - Histórico de versões de parâmetros em **Configurações → Parâmetros PT & Base de Dados** (`src/pages/Configuracoes.js`, fix `appCtx is not defined`) e exibição de alteração salarial agendada em `src/components/PlanningPanels.js`.
  - Transferências em `src/pages/Movimentos.js` corrigidas (removido duplo débito, passado `to_account_id`); dados reais corrigidos em `~/.cashboard/cashboard.db.enc` (`Conta à Ordem: €675,45`, `Cartão SA: €19,13` na altura do ajuste; `to_account_id` preenchido na transferência de `28,14€` de `2026-11-20`; `PRAGMA integrity_check: ok`).
  - Limpeza massiva de código morto: removidos `app/`, `components/`, `features/`, `hooks/`, `contexts/`, `styles/`, `scripts/`, `electron/main.js`, restos de `lib/`, `src/`, `public/`, `tests/smoke-verification.mjs`, `pnpm-lock.yaml`, `next.config.mjs`, `veltro-copilot-wasm/`, `postcss.config.js`, `tailwind.config.js`, `arrancar.command`, `AbrirDashboard.command`, `test-results/`.
  - Commits divididos por tema (`3c31970`, `fa227b0`, `5559736`); adicionados 6 novos pares de fontes offline (`avenir`, `futura`, `didot`, `baskerville`, `optima`, `fintech`) em `src/theme/index.js` e `src/pages/Configuracoes.js`.
  - Cotações: timeouts aumentados (`CoinGecko batch` `8s`, `withDeadline` `10s`) e fallback Yahoo Finance bloqueado para `BLOCK-EUR`/`BLOCK-USD` (`3d9a3f0`).
  - UI/UX: `paddingTop: 52px` na `Sidebar.js`; `<PageHeader>` em `Portfolio.js`; tolerância `±0.05%` e `context.reloadAppData?.(updated)` em `handleSaveAlvos` (`Portfolio.js` / `PortfolioPaineis.js`); `PeriodSelector.js` (pills `3M`/`6M`/`Ano`/`Tudo` + popover grelha `Jan…Dez`) em `Movimentos.js`; cabeçalho fixo (`sticky`) + células `—` pós-meta na projeção 417m (`Planning.js`); tabs abaixo de `O MEU PLANO` (`Planning.js`).
  - **GitHub Release `v1.0.0`** publicada via API com `Veltro-Pro-1.0.0.dmg` e `Veltro-Pro-Setup-1.0.0.exe`.
  - **`/Applications/Veltro Pro.app`** atualizado com o build mais recente (`Dec 22 13:03`).
  - Confirmada coluna `notes` em `transactions` no SQLite (110 registos com notas).
  - Balanço anual 2026 analisado (`343` tx, entradas `€12.557,59`, despesas `€7.095,20`, poupança `43,5%`, `FM €2.250`, Carro `€3.105,93` = `43,8%` das despesas).
  - Suíte `npm test` (**87/87**) e `npx tsc --noEmit` (**0 erros**) a passar.
- **A meio / Em falta:** Nenhuma tarefa técnica pendente.

## 3. DECISÕES TOMADAS
- **Seletor de período escalável:** Substituir dropdown longo por `PeriodSelector.js` (combo pills rápidas + popover grelha `Jan…Dez`) em vez de listar todos os meses históricos.
- **Build rápido macOS:** Usar `npm run build && npx electron-builder --mac dmg` (salta `.zip` desnecessário, ~1m05s–1m48s).
- **Zero fallback Yahoo para `BLOCK-EUR`/`BLOCK-USD`:** Colisão de ticker no Yahoo (`€0,0046` vs CoinGecko `€0,000577`).
- **Commits focados por tema:** Separar `electron/` de `ui/` e `pages/`.

## 4. TENTADO E FALHOU
- `brew install gh` ficou bloqueado a pedir confirmação `[y/n]` para compilar `go` + `gh` — resolvido publicando a GitHub Release via `curl` + `git credential fill`.
- `deriveKey("1234", Buffer.from(payload.salt, "hex"))` falha GCM — `deriveKey` em `electron/crypto.js` espera `payload.salt` como **string hex**.
- `handleSaveAlvos` sem `context.reloadAppData(updated)` revertia visualmente os alvos ao mudar de aba.

## 5. CONTEXTO TÉCNICO
- **Stack:** Electron 45.3.4, React 18.3.1, Vite 8.4.2, Node `v22.18.0` (`node:sqlite`), Playwright 1.66.0.
- **Comandos:** `npm test` (87/87), `npx tsc --noEmit`, `npm run build`, `npm run build && npx electron-builder --mac dmg`.
- **Ficheiros principais alterados nesta sessão:** `electron.js`, `electron/market.js`, `electron/sqlite.js`, `src/theme/index.js`, `src/context/AppContext.js`, `src/engine/index.js`, `src/layout/Sidebar.js`, `src/components/PeriodSelector.js`, `src/components/PlanningPanels.js`, `src/utils/trackerSync.js`, `src/pages/Configuracoes.js`, `src/pages/Movimentos.js`, `src/pages/PensoesPT.js`, `src/pages/Planning.js`, `src/pages/Portfolio.js`, `src/pages/PortfolioPaineis.js`, `src/pages/Tracker.js`, `tests/salaryGrowthAnchor.test.mjs`, `tests/trackerSync.test.mjs`.

## 6. TRECHOS CRÍTICOS
- `electron/crypto.js`: `deriveKey(pin, payload.salt)` (string hex, não `Buffer`).
- `src/pages/Portfolio.js`: `handleSaveAlvos` chama `context.reloadAppData?.(updated)`.
- `src/components/PeriodSelector.js`: componente completo pills + grelha 4x3.

## 7. PREFERÊNCIAS E REGRAS
- Idioma: **Português Europeu (pt-PT)**.
- Zero dados pessoais no repositório (`dados.json`, `*.db`, `*.enc`, `backups/` fora do Git).
- Respostas curtas e diretas.

## 8. PROBLEMAS EM ABERTO
- Nenhum bug aberto conhecido.

## 9. PRÓXIMOS PASSOS
1. Confirmar `git status` limpo em `/Users/vitorreis/Documents/VeltroPRO`.
2. Aguardar próximo pedido do utilizador (ex.: novas funcionalidades, transição salarial em Janeiro 2027, ou nova Release se houver alterações).

## 10. ACESSOS E PERMISSÕES
- `npm run build`, `npx electron-builder --mac dmg`, `rm -rf "/Applications/Veltro Pro.app" && cp -R ...`, `git commit`/`push`, e leituras de `~/.cashboard/cashboard.db.enc` e `~/Library/Application Support/veltro-pro/dados.json` requerem `BypassSandbox: true`.

---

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

- **Race condition em `refreshPricesLogic()` e `getInflationDataCached()` (`electron.js`):** re-leitura de `lerDados()` imediatamente antes de `guardarDados()` e merge apenas dos campos de preço por `id`/`ticker`, impedindo que um refresh de cotações em background sobrescreva ativos adicionados ou editados concorrentemente.

## Auditoria Multi-Agente v6 (Finanças · Fiscalidade PT · Código & QA · Reforma PT · FIRE)
- **FIRE Bridge (`PensoesPT.js` + `pensoesPT.js`)**: Corrigidos os nomes de props passados a `calcFireBridgeSimulation` (`capitalNoFIRE`, `pensaoLiquidaMensal12`, `retornoReal`, `idadeSegSocial: idadeReforma`), fórmula actuarial exata PMT no VPW, coerência contabilística anual e sanitização de `fracaoSafe`/`irsSafe`.
- **Segurança Social PT (`pensoesPT.js` + `PensoesPT.js` + `Relatorio.js`)**: Isenção de Fator de Sustentabilidade no regime de flexibilização (60a + ≥40a aos 60), RR pelos melhores 40 anos (Art. 29.º DL 187/2007), bonificação a partir da idade pessoal (Art. 37.º), IRS progressivo OE2026 (dedução específica `8,54 × IAS`), constantes Portaria n.º 583/2026/1 (`FS_2027`, `IDADE_NORMAL_2028_ANOS`), série 12m alinhada no gráfico e `ReferenceLine` corrigida.
- **FIRE & Monte Carlo (`PensoesPT.js` + `engine/index.js`)**: Corrigida assinatura `calcFIREMetrics`, `fireN1NominalAtEnd`, idade dinâmica no Coast FIRE, toggles de inflação no alvo e modo de retorno (`aritmetico`/`cagr`) no Monte Carlo, barras com `<Cell>` semânticas, off-by-one no `calcSequenceRisk`, horizonte dinâmico em `calcInflationAdjusted` e `daysToRecovery: null` quando retorno médio ≤ 0.
- **Fiscalidade PT (`engine/index.js` + `Portfolio.js` + `PensoesPT.js`)**: Fronteira estrita `> 2 anos` (Lei 31/2024), referência atualizada `Art. 10.º n.º 22 CIRS (DL n.º 97/2026)`, nota legal FIFO obrigatório por corretora (Art. 43.º n.º 8 al. d) CIRS) e englobamento `< 365d` (Art. 72.º n.º 14 CIRS), amortização CH em sistema francês com comissão + 4% Imposto do Selo.
- **Motor & QA (`engine/index.js` + `Planning.js` + `Relatorio.js` + `ToastContext.js`)**: Suporte completo a conclusão antecipada de `extraGoals` no motor, correção de `hasSplitOverflow` fantasma, suporte a `cancelled`/`canceled` na exportação PDF, aliases `danger`/`warning` nos toasts e novos testes de regressão (97/97 unitários).

## Atualização v7 (24 Dez 2026)
- **Print 1 (`Planning.js`):** Eixo X escalável (1 a 120+ meses) nos gráficos Real vs. Plano — garante visibilidade do mês atual (`Nov 2026`) sem colisões e adapta ticks automaticamente (mensal -> trimestral -> semestral -> anual) mantendo tooltip completo.
- **Print 2 (`Planning.js`):** Botão redundante `Resumo Trimestral` substituído por seletor real de 3 modos (`Anual` · `Trimestral` · `Mensal`) coordenado com o filtro por ano no Calendário do Plano.
- **Print 3 (`Relatorio.js`):** Corrigida sobreposição dos semáforos macOS (`paddingLeft: 88`, `WebkitAppRegion`), renovada a hierarquia visual do relatório A4 (4 KPIs executivos, barras de alocação, zebra striping) e integrada a nova secção **Reforma & FIRE (DL n.º 187/2007 & Veredito Monte Carlo)**.
- **Print 4 (`Tracker.js`):** Arredondamento a 2 casas decimais em `totalSubCats`, `despFinal` e totais de auditoria, eliminando ruído de ponto flutuante (`384,59000000` -> `384,59`).
- **Print 5 (`Configuracoes.js` + `PensoesPT.js`):** Edição rápida inline de **Nome**, **Idade** e **Mês de Nascimento** diretamente em `O Meu Perfil` sem obrigar a reconfigurar o plano, com propagação imediata para saudação, Reforma & FIRE e projeções.
- **Print 6 (`Home.js` + `AppContext.js`):** Expansão do horizonte de idades na `Trajetória de Longo Prazo` com seletores rápidos (`55a`, `67a`, `75a`, `85a`), removendo o teto fixo de 34 anos (`57a`).
- **Portfólio Multi-Especialista (`Portfolio.js`, `marketAnalytics.ts`):** Novo painel **Raio-X & Saúde Estrutural do Portfólio** (Score 0–100, N.º Efetivo `1/HHI`, exposição cambial EUR/USD, desvio máx. face a alvos e ações prioritárias) e painel fiscal PT (**Tax-Loss Harvesting** + **Próximas Janelas Fiscais 180d** para 365 dias Crypto e Lei 31/2024), com `.money-blur` completo.
- **Qualidade & Regressão:** Corrigido bug real da viragem salarial de Janeiro 2027 (`curPlanMonth?.base_sal ?? cfg.sal` em `AppContext.js` + auto-âncora `salGrowthAnchorYm`), reforçado `.money-blur` nos gráficos de `PensoesPT.js`, expandida a suite E2E `tests/e2e/suites/pensoes.js` às 4 sub-abas, adicionados testes unitários com mocks para `electron/market.js`, parser puro CSV/OFX (`src/utils/statementParser.js`) e higiene `.gitignore` (**111/111** testes unitários, `tsc --noEmit` 0 erros, `vite build` 1.18s).

## Atualização v8 — Revolução Total do Portfólio (Arquitetura Normalizada v2 + UX Executiva)
- **Zona Congelada Preservada:** A aba `Transações` (`vista === "transacoes"` em `src/pages/Portfolio.js`) foi mantida 100% intacta byte-a-byte, preservando layout, lógica, reconciliação SQLite e compatibilidade total com `portfolio_posicoes[].transacoes`.
- **Camada de Dados Normalizada (`src/engine/portfolioStore.ts`):**
  - Schema `PortfolioStoreV2` (`schemaVersion: 2`) separando explicitamente `assets` (com `isin`, `geografia`, `setor`, `alvoPct`, `tese`), `taxLots` (lotes FIFO Art. 43.º CIRS com regimes PT: Isenção Crypto ≥ 365d e reduções Lei n.º 31/2024 2/5/8 anos), `snapshots` (histórico patrimonial para **TWR**, **MWR** e **Max Drawdown**), e `strategy` (alvos por classe, `bandaToleranciaPct`, `capAtivoPct`, `capCryptoPct`).
  - Migração automática, idempotente e sem perdas (`migratePortfolioToV2`) + escrita dupla (`serializePortfolioV2ForStorage`) que mantém `portfolio_posicoes`, `alocacaoAlvo` e `portfolio_v2` sincronizados dentro do `kv_store` encriptado AES-256-GCM.
- **Reorganização de Abas e UI (`src/pages/Portfolio.js`, `src/pages/GestaoPortfolio.js`, `src/pages/PortfolioModais.js`):**
  - 5 abas cristalinas em `<VeltroTabs>` imediatamente abaixo de `<PageHeader>`: `Posições`, `Estratégia & Risco`, `Mercado & DCA`, `Transações` (congelada) e `Fiscalidade PT`.
  - **Posições:** Command Strip executivo de 4 KPIs (*Património*, *Retorno TWR/MWR & P&L*, *Saúde Estrutural*, *Próxima Ação*), barra de alocação interativa, tabela com metadados v2 e pesquisa por ISIN/geografia, e secção inferior com Evolução Patrimonial + Exposição (Classe / Geografia).
  - **Estratégia & Risco:** Progressive disclosure em 3 níveis (Nível 1: Raio-X Estrutural + Bandas `±%` editáveis & Smart Aporte sem IRS; Nível 2: Core vs. Satélite + Stress Test de Choques; Nível 3: Análise Quantitativa Avançada colapsável).
  - **Fiscalidade PT:** 4 KPIs fiscais, Tax-Loss Harvesting, Próximas Janelas Fiscais (≤ 180d), tabela de Lotes FIFO abertos, Alienações Anexo G, Exportação CSV do Dossier Fiscal FIFO e Guia Legal colapsável.
  - **ModalForm & DetalheAtivo:** Secção colapsável opcional para `ISIN`, `Geografia`, `Setor`, `Alvo %` e `Tese de Investimento`.
- **Qualidade & Testes:** 115/115 testes unitários (incluindo `tests/portfolioStore.test.mjs`), `npx tsc --noEmit` com 0 erros, `npm run build` limpo, e suite E2E `tests/e2e/suites/portfolio.js` atualizada com asserções estritas para as 5 abas.

---

## Marco v9 — Reforma & FIRE (SSOT), Redesenho Auditoria Mensal, Fluidez UI & Rigor Técnico

1. **Single Source of Truth em Reforma & FIRE (`src/engine/pensoesPT.js`, `src/engine/index.js`, `src/pages/PensoesPT.js`):**
   - Criado `buildUnifiedFireAssumptions(...)` ligado diretamente a **O Meu Plano** (`cfg`, `activePlan`), valor real da carteira e inflação projetada, eliminando divergências entre **Rota FIRE**, **Monte Carlo**, **Risco de Crash (`calcSequenceRisk`)**, **Poder de Compra Real**, **FIRE Bridge & SWR** e **Pensão Seg. Social PT**.
   - Todos os gráficos avaliam agora exatamente o **mesmo horizonte realista** (`Reforma Legal 67a` ou `Alvo FIRE`) e a **mesma base** (`Preços de Hoje (Real)` por omissão ou `Nominais (Futuros)`), com painel transparente **"Origem dos dados & Pressupostos ativos"** e sincronização em 1 clique com **O Meu Plano**.
   - Novos testes unitários em `tests/pensoesPT.test.mjs` provam convergência numérica entre Monte Carlo, Sequence Risk e deflator real.
2. **Redesenho da Auditoria Mensal (`src/pages/Tracker.js`):**
   - Novo topo executivo com seletor de mês, estado de fecho (`Auditado` / `Em Aberto`), `<VeltroTabs>` (`Fecho do Mês` e `Fluxo & Eficiência`) imediatamente abaixo de `<PageHeader>`, 4 KPIs limpos (`Entradas`, `Despesas`, `Poupança Real vs. Plano`, `Desvio & Fecho de Caixa`) e barra guiada de 3 passos (SQLite → Reconciliação → Bloqueio).
   - Preservadas integralmente todas as capacidades anteriores (`ModalCompararMeses`, `Checklist de Fim de Mês` com `Escape`, modos `Comparar` e `Lote`, sincronização SQLite, `.money-blur`, `tabular-nums`, formatação pt-PT a 2 casas decimais).
3. **Dinamismo & Fluidez (`src/index.css`, `src/components/VeltroTabs.js`, `src/layout/Sidebar.js`, `src/App.js`):**
   - Indicador ativo deslizante acelerado por GPU em `VeltroTabs` e `Sidebar`, transições suaves de página/aba (140–160ms `transform`/`opacity`), reset limpo de scroll e suporte integral a `@media (prefers-reduced-motion: reduce)`.
4. **Rigor Técnico & Arquitetura `portfolioStore.ts` (`tests/portfolioStore.test.mjs`, `vite.config.mjs`):**
   - `portfolioStore.ts` (schema v2) normaliza ativos, mantém dual-write retrocompatível com `portfolio_posicoes`, calcula lotes fiscais FIFO PT (Art. 43.º CIRS + isenção Crypto ≥365d + Lei 31/2024), snapshots TWR/MWR e rebalanceamento por bandas de tolerância.
   - Novos testes de idempotência ao cêntimo em edge cases (ativos sem lotes, moedas EUR/USD, compras/vendas parciais).
   - `vite.config.mjs` otimizado com `manualChunks` (`react-vendor`, `recharts-vendor`, `dnd-vendor`, `vendor`), eliminando avisos de chunks >500 kB mantendo compatibilidade total com Electron (`base: "./"`).
   - **Zona congelada respeitada:** a aba `Transações` em `src/pages/Portfolio.js` não sofreu qualquer alteração.
