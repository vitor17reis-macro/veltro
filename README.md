# Veltro Pro

Aplicação desktop (Electron + React) para gestão financeira pessoal, planeamento patrimonial multi-fase, portfólio de investimentos (ETFs e Criptoativos), simulação FIRE e cálculo de pensões em Portugal.

---

## Guia Visual Passo a Passo

> **Nota:** Todas as 14 capturas abaixo foram geradas com uma **conta fictícia de demonstração** (*Ana Ferreira*, nascida em 1995), sem quaisquer dados pessoais reais.

### Fase A — Configuração Inicial (Assistente de Onboarding em 4 Passos)

#### 1. Perfil, Idade & Rendimento
Define o teu nome, ano de nascimento (que ajusta automaticamente o horizonte do plano até aos 67 anos), rendimento líquido mensal e despesas fixas.

![Onboarding — Perfil e Rendimento](docs/screenshots/01_onboarding_perfil.png)

#### 2. Objetivos & Metas Financeiras
Configura as tuas metas principais (Fundo de Emergência, Carro, Casa) e adiciona objetivos extra ilimitados com valores-alvo personalizados.

![Onboarding — Objetivos e Metas](docs/screenshots/02_onboarding_objetivos.png)

#### 3. Preferências de Investimento (ETFs & Cripto)
Escolhe explicitamente se pretendes incluir ETFs/ações e/ou criptoativos na tua estratégia patrimonial.

![Onboarding — Investimentos](docs/screenshots/03_onboarding_investimentos.png)

#### 4. Fases do Plano até aos 67 Anos
Define o número de fases (`1` a `4`) e os gatilhos de transição (**Por Meta** ou **Por Mês Fixo**) para estruturar a tua acumulação até à reforma.

![Onboarding — Fases do Plano](docs/screenshots/04_onboarding_fases.png)

---

### Fase B — Fluxo Mensal Recomendado (2.º → 3.º → 4.º ícone)

#### 5. Movimentos — Registo Diário (2.º ícone da barra lateral)
**Começa sempre por aqui.** Regista as tuas receitas, despesas, transferências e compras de investimentos (cripto ou ativos tradicionais) diretamente na base de dados local SQLite.

![Movimentos — Registo de Transação](docs/screenshots/05_movimentos_registo.png)

#### 6. Movimentos — Contas & Histórico Consolidado
Acompanha os saldos de todas as tuas contas (Ordenado, Fundo de Emergência, Corretora ETFs, Binance Cripto) e o histórico completo de movimentos categorizados.

![Movimentos — Lista e Contas](docs/screenshots/06_movimentos_lista.png)

#### 7. Auditoria Mensal — Fecho Automático (3.º ícone da barra lateral)
Depois de registares os movimentos no 2.º ícone, faz aqui a **auditoria do mês** — que pode ser preenchida automaticamente a partir dos movimentos registados (ou ajustada manualmente).

![Auditoria Mensal — Preenchimento Automático](docs/screenshots/07_auditoria_automatica.png)

#### 8. Auditoria Mensal — Histórico Real vs. Planeado
Ao validar e bloquear cada mês auditado, o Veltro Pro guarda o histórico real, compara-o com o teu plano e recalcula automaticamente a trajetória restante.

![Auditoria Mensal — Histórico Auditado](docs/screenshots/08_auditoria_historico.png)

#### 9. Portfólio — Posições em Carteira (4.º ícone da barra lateral)
Regista e acompanha as tuas posições em ETFs (`VWCE.DE`, `IWDA.AS`), ações e criptoativos (`BTC-EUR`, `ETH-EUR`) com cotações de mercado e integração Binance.

> **Dica de fluxo:** Sempre que registares um novo investimento (em cripto ou mercado tradicional) no **Portfólio**, regista-o primeiro em **Movimentos** (2.º ícone) para manter o fluxo de caixa e a auditoria mensal consistentes.

![Portfólio — Posições em Carteira](docs/screenshots/09_portfolio_posicoes.png)

#### 10. Portfólio — Alocação Core/Satélite, Rebalanceamento & FIRE
Analisa a distribuição **Core vs. Satélite**, recebe alertas automáticos de rebalanceamento (`±5%`), compara com Benchmarks e consulta métricas FIRE (Monte Carlo, Coast FIRE, VaR e Drawdown).

![Portfólio — Métricas FIRE e Rebalanceamento](docs/screenshots/10_portfolio_fire.png)

---

### Fase C — Visão Consolidada, Planeamento & Segurança

#### 11. Visão Geral / Dashboard (1.º ícone da barra lateral)
O centro de comando do teu património: património líquido consolidado, evolução histórica, fluxo do salário mensal, composição dos ativos e progresso de cada meta.

![Visão Geral — Dashboard](docs/screenshots/11_visao_geral.png)

#### 12. O Meu Plano (5.º ícone da barra lateral)
Motor de simulação patrimonial multi-fase com horizonte dinâmico ajustado à tua idade até aos 67 anos, regimes salariais futuros, alertas de sobrealocação e edição completa por fase.

![O Meu Plano — Motor Multi-Fase](docs/screenshots/12_o_meu_plano.png)

#### 13. Pensões PT (6.º ícone da barra lateral)
Simulador de reforma adaptado às regras da Segurança Social em Portugal (DL 187/2007), com cálculo de pensão estimada, bonificações/penalizações e impacto na independência financeira.

![Pensões PT — Simulador de Reforma](docs/screenshots/13_pensoes_pt.png)

#### 14. Configurações, Perfil & Segurança / PIN (7.º ícone da barra lateral)
Gestão do perfil do utilizador, preferências visuais (tema, densidade, moeda, formato de data), exportação JSON/PDF, log de auditoria e **definição/alteração de PIN** com encriptação local **AES-256-GCM** e suporte a Touch ID no macOS.

![Configurações — Perfil e Segurança PIN](docs/screenshots/14_configuracoes_pin.png)

---

## Segurança

* **Isolamento Electron:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` nas janelas `BrowserWindow`, `contextBridge` restrito em `preload.js` e bloqueio de navegação/popups externos (`will-navigate`, `will-redirect`, `setWindowOpenHandler`).
* **Content Security Policy (CSP):** Definida em `public/index.html` com `object-src 'none'` e `base-uri 'self'`.
* **Encriptação em Repouso:** Cifra opcional **AES-256-GCM** com derivação de chave `scrypt`, escrita atómica (`dados.json` e `backups/`), bloqueio por PIN com rate-limiting e Touch ID (macOS).

---

## Atalhos de Teclado

| Atalho | Ação |
| --- | --- |
| `Esc` | Fechar Assistente / Modais |
| `Alt + 1` | Início (Dashboard) |
| `Alt + 2` | Movimentos |
| `Alt + 3` | Auditoria Mensal |
| `Alt + 4` | Portfólio |
| `Alt + 5` | O Meu Plano |
| `Alt + 6` | Pensões PT |
| `Alt + 7` | Configurações |

---

## Scripts Disponíveis

```bash
# Desenvolvimento (React + Electron)
npm run dev

# Executar em modo produção local
npm run prod

# Build web (pasta build/)
npm run build

# Executar suíte de testes unitários e de segurança
npm test

# Executar teste E2E em Electron real (Playwright)
npm run test:e2e

# Empacotar aplicação nativa
npm run dist:mac   # macOS (.dmg / .zip)
npm run dist:win   # Windows (.exe NSIS / portátil)
npm run dist:all   # macOS + Windows
```

---

## Notas de Instalação & Privacidade

* **macOS (Gatekeeper sem assinatura paga):** Se o macOS avisar que a app não pôde ser verificada ao abrir o `.dmg`, executa uma vez no Terminal:
  ```bash
  xattr -cr "/Applications/Veltro Pro.app"
  ```
* **Backups Locais & Privacidade:** Todos os dados são guardados localmente (sem cloud). Exporta periodicamente um backup encriptado em **Configurações → Exportar Backup Encriptado** e guarda-o num local seguro (USB/Drive pessoal).

