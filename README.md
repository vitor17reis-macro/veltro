# Veltro Pro

Aplicação desktop (Electron + React) para gestão financeira pessoal, planeamento patrimonial multi-fase, portfólio de investimentos (ETFs e Criptoativos), simulação FIRE e cálculo de pensões em Portugal.

---

## Funcionalidades Principais

* **Assistente de Plano Personalizado (4 Passos):** Configuração guiada de perfil, idade, mês/ano de início do plano, objetivos principais e **objetivos extra ilimitados**, toggles explícitos de ETF/Cripto, número de fases (`1` a `4`) e gatilhos de transição (**Por Meta** ou **Por Mês Fixo**).
* **O Meu Plano:** Motor de simulação para 417 meses com alertas de sobrealocação, comparação Real vs. Planeado, regimes salariais futuros e edição completa por fase.
* **Dashboard & Portfólio:** Património líquido consolidado, alocação Core/Satélite, alertas de rebalanceamento (`±5%`), Benchmark e métricas FIRE (Monte Carlo, Coast FIRE, VaR, Drawdown).
* **Pensões PT:** Simulador de reforma em Portugal com regras da Segurança Social, bonificações e impacto na independência financeira.
* **Configurações & Produtividade:** Cartão de **O Meu Perfil**, preferências visuais (tema, densidade, moeda, formato de data), exportação JSON/PDF, log de auditoria e atalhos de teclado.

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

# Executar suíte de testes unitários e de segurança (29 testes)
npm test

# Empacotar aplicação nativa
npm run dist:mac   # macOS (.dmg / .zip)
npm run dist:win   # Windows (.exe NSIS / portátil)
npm run dist:all   # macOS + Windows
```
