# Veltro Pro

Aplicação desktop (Electron + React) para gestão financeira pessoal, planeamento patrimonial multi-fase, portfólio de investimentos (ETFs e Criptoativos), simulação FIRE e cálculo de pensões em Portugal.

---

## Guia Visual da Aplicação

> **Nota:** Todas as capturas abaixo utilizam uma **conta fictícia de demonstração** (*Ana Ferreira*, nascida em 1995), sem quaisquer dados pessoais reais.

### 1. Criação de Perfil & Assistente Inicial (Onboarding)
Ao abrir o Veltro Pro pela primeira vez, um assistente guiado de 4 passos configura o teu perfil (nome, ano de nascimento, rendimento líquido e despesas fixas), os teus objetivos financeiros (Fundo de Emergência, Carro, Casa e objetivos extra ilimitados), as preferências de investimento (ETFs/Cripto) e o número de fases do teu plano até à reforma aos 67 anos.

![Assistente Inicial — Criação de Perfil](docs/screenshots/01_onboarding.png)

---

### 2. Visão Geral (Dashboard)
O centro de comando do teu património. Mostra o património líquido consolidado, a evolução histórica, o fluxo do salário mensal, a composição dos ativos (Liquidez, ETFs, Cripto), o progresso de cada objetivo e os indicadores de independência financeira (FIRE).

![Visão Geral — Dashboard](docs/screenshots/02_visao_geral.png)

---

### 3. Movimentos & Contas (2.º ícone da barra lateral)
**Começa sempre por aqui no teu dia-a-dia.** Regista todas as tuas despesas, receitas, transferências e compras de investimentos (cripto ou ativos tradicionais). Este registo em SQLite alimenta diretamente a auditoria mensal e garante consistência com o portfólio.

![Movimentos e Contas](docs/screenshots/03_movimentos.png)

---

### 4. Auditoria Mensal (3.º ícone da barra lateral)
Depois de registares as despesas e receitas em **Movimentos**, faz aqui o fecho do mês. A auditoria pode ser feita de forma **automática** a partir dos movimentos já lançados (ou ajustada manualmente). Ao bloquear um mês auditado, o Veltro Pro compara a execução **Real vs. Planeada** e recalcula o resto do horizonte.

![Auditoria Mensal](docs/screenshots/04_auditoria.png)

---

### 5. Portfólio de Investimentos (4.º ícone da barra lateral)
Acompanhamento detalhado das tuas posições em ETFs, ações e criptoativos (com cotações de mercado e integração Binance), alocação **Core vs. Satélite**, alertas automáticos de rebalanceamento (`±5%`), Benchmark e métricas de risco/FIRE (Monte Carlo, Coast FIRE, VaR e Drawdown).

> **Dica de fluxo:** Sempre que registares um novo investimento (em cripto ou mercado tradicional) no **Portfólio**, certifica-te de que o registas primeiro em **Movimentos** (2.º ícone) para que o fluxo de caixa e a auditoria mensal fiquem certos.

![Portfólio de Investimentos](docs/screenshots/05_portfolio.png)

---

### 6. O Meu Plano
Motor de simulação patrimonial multi-fase (1 a 4 fases) com horizonte dinâmico ajustado à tua idade até aos 67 anos. Permite definir gatilhos de transição (**Por Meta** ou **Por Mês Fixo**), simular regimes salariais futuros, detetar alertas de sobrealocação e visualizar a trajetória completa do património.

![O Meu Plano — Motor Multi-Fase](docs/screenshots/06_plano.png)

---

### 7. Pensões PT
Simulador de reforma adaptado às regras da Segurança Social em Portugal. Calcula a pensão estimada com base nos anos de descontos, idade de reforma, bonificações/penalizações e mostra o impacto direto da pensão pública no teu plano de independência financeira.

![Pensões PT — Simulador de Reforma](docs/screenshots/07_pensoes.png)

---

### 8. Configurações, Perfil & Segurança (PIN)
Gestão do perfil do utilizador, preferências visuais (tema, densidade, moeda, formato de data), exportação/importação de cópias de segurança (JSON/PDF), log de auditoria e **definição/alteração de PIN** com encriptação local **AES-256-GCM** e suporte a Touch ID no macOS.

![Configurações, Perfil e Segurança PIN](docs/screenshots/08_configuracoes.png)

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

# Empacotar aplicação nativa
npm run dist:mac   # macOS (.dmg / .zip)
npm run dist:win   # Windows (.exe NSIS / portátil)
npm run dist:all   # macOS + Windows
```
