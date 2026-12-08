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
