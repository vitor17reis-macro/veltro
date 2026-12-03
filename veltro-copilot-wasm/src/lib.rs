use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use wasm_bindgen::prelude::*;

#[derive(Deserialize, Clone, Debug)]
pub struct TxInput {
    pub description: Option<String>,
    pub category: Option<String>,
    pub account_id: Option<String>,
    #[serde(rename = "type")]
    pub tx_type: Option<String>,
    pub amount: Option<f64>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct CategoryInput {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub cat_type: Option<String>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct AccountInput {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub acc_type: Option<String>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct PositionInput {
    pub ticker: String,
    pub nome: Option<String>,
    pub categoria: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct ParsedCommand {
    pub intent: String,
    pub confidence: f64,
    pub amount: Option<f64>,
    pub amount2: Option<f64>,
    pub date_ref: Option<String>,
    pub period: Option<String>,
    pub description: Option<String>,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub account_id: Option<String>,
    pub account_name: Option<String>,
    pub to_account_id: Option<String>,
    pub to_account_name: Option<String>,
    pub ticker: Option<String>,
    pub route: Option<String>,
    pub tab: Option<String>,
    pub param_key: Option<String>,
    pub explanation: String,
}

#[wasm_bindgen]
pub struct VeltroCopilotEngine {
    // Naive Bayes: category_id -> (token -> count)
    cat_token_counts: HashMap<String, HashMap<String, f64>>,
    cat_doc_counts: HashMap<String, f64>,
    total_docs: f64,
    vocab: HashSet<String>,
    // Exact / normalized description -> (category_id, account_id, canonical_desc)
    desc_memory: HashMap<String, (String, Option<String>, String)>,
    categories: Vec<CategoryInput>,
    accounts: Vec<AccountInput>,
    positions: Vec<PositionInput>,
}

fn normalize_pt(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.to_lowercase().chars() {
        let mapped = match ch {
            'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            _ => ch,
        };
        out.push(mapped);
    }
    out
}

fn tokenize(input: &str) -> Vec<String> {
    let norm = normalize_pt(input);
    let stopwords: HashSet<&str> = [
        "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "para", "por", "com",
        "um", "uma", "o", "a", "os", "as", "e", "ou", "que", "eu", "meu", "minha", "meus",
        "minhas", "este", "esta", "esse", "essa", "ao", "aos", "pelo", "pela", "euros", "eur",
    ]
    .into_iter()
    .collect();

    norm.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty() && w.len() >= 2 && !stopwords.contains(w))
        .map(|w| w.to_string())
        .collect()
}

fn extract_numbers(input: &str) -> Vec<f64> {
    let mut nums = Vec::new();
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() {
            let start = i;
            while i < chars.len()
                && (chars[i].is_ascii_digit() || chars[i] == ',' || chars[i] == '.')
            {
                i += 1;
            }
            let raw: String = chars[start..i].iter().collect();
            let trimmed = raw.trim_end_matches(|c| c == '.' || c == ',');
            // Ignorar anos isolados (2020..2035) quando não têm €
            let normalized = if trimmed.contains(',') && trimmed.contains('.') {
                trimmed.replace('.', "").replace(',', ".")
            } else if trimmed.contains(',') {
                trimmed.replace(',', ".")
            } else {
                trimmed.to_string()
            };
            if let Ok(val) = normalized.parse::<f64>() {
                if val > 0.0 && !(val >= 2020.0 && val <= 2035.0 && !raw.contains(',')) {
                    nums.push(val);
                }
            }
        } else {
            i += 1;
        }
    }
    nums
}

fn extract_date_period(norm: &str) -> (Option<String>, Option<String>) {
    if norm.contains("anteontem") {
        return (Some("day_before_yesterday".into()), Some("day".into()));
    }
    if norm.contains("ontem") {
        return (Some("yesterday".into()), Some("day".into()));
    }
    if norm.contains("hoje") {
        return (Some("today".into()), Some("day".into()));
    }
    if norm.contains("mes passado") || norm.contains("ultimo mes") {
        return (Some("last_month".into()), Some("last_month".into()));
    }
    if norm.contains("este mes") || norm.contains("mes atual") {
        return (Some("this_month".into()), Some("this_month".into()));
    }
    if norm.contains("ano passado") || norm.contains("ultimo ano") {
        return (Some("last_year".into()), Some("last_year".into()));
    }
    if norm.contains("este ano") || norm.contains("ano atual") {
        return (Some("this_year".into()), Some("this_year".into()));
    }
    let months = [
        ("janeiro", "01"),
        ("fevereiro", "02"),
        ("marco", "03"),
        ("abril", "04"),
        ("maio", "05"),
        ("junho", "06"),
        ("julho", "07"),
        ("agosto", "08"),
        ("setembro", "09"),
        ("outubro", "10"),
        ("novembro", "11"),
        ("dezembro", "12"),
    ];
    for (name, num) in months {
        if norm.contains(name) {
            return (Some(format!("month:{}", num)), Some(format!("month:{}", num)));
        }
    }
    (None, None)
}

#[wasm_bindgen]
impl VeltroCopilotEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> VeltroCopilotEngine {
        VeltroCopilotEngine {
            cat_token_counts: HashMap::new(),
            cat_doc_counts: HashMap::new(),
            total_docs: 0.0,
            vocab: HashSet::new(),
            desc_memory: HashMap::new(),
            categories: Vec::new(),
            accounts: Vec::new(),
            positions: Vec::new(),
        }
    }

    pub fn train(
        &mut self,
        txs_json: &str,
        cats_json: &str,
        accs_json: &str,
        pos_json: &str,
    ) -> usize {
        self.cat_token_counts.clear();
        self.cat_doc_counts.clear();
        self.vocab.clear();
        self.desc_memory.clear();
        self.total_docs = 0.0;

        self.categories = serde_json::from_str(cats_json).unwrap_or_default();
        self.accounts = serde_json::from_str(accs_json).unwrap_or_default();
        self.positions = serde_json::from_str(pos_json).unwrap_or_default();
        let txs: Vec<TxInput> = serde_json::from_str(txs_json).unwrap_or_default();

        for tx in &txs {
            if let (Some(desc), Some(cat_id)) = (&tx.description, &tx.category) {
                let norm_desc = normalize_pt(desc).trim().to_string();
                if !norm_desc.is_empty() {
                    self.desc_memory
                        .entry(norm_desc)
                        .or_insert((cat_id.clone(), tx.account_id.clone(), desc.clone()));
                }
                let tokens = tokenize(desc);
                if tokens.is_empty() {
                    continue;
                }
                *self.cat_doc_counts.entry(cat_id.clone()).or_insert(0.0) += 1.0;
                self.total_docs += 1.0;
                let map = self.cat_token_counts.entry(cat_id.clone()).or_default();
                for tok in tokens {
                    self.vocab.insert(tok.clone());
                    *map.entry(tok).or_insert(0.0) += 1.0;
                }
            }
        }
        txs.len()
    }

    pub fn parse_command_json(&self, input: &str) -> String {
        let parsed = self.parse_internal(input);
        serde_json::to_string(&parsed).unwrap_or_else(|_| "{}".into())
    }
}

impl VeltroCopilotEngine {
    fn predict_category(&self, text: &str) -> Option<(String, String, f64)> {
        let norm = normalize_pt(text);
        // 1. Match direto por nome da categoria
        for c in &self.categories {
            let cn = normalize_pt(&c.name);
            if !cn.is_empty() && norm.contains(&cn) {
                return Some((c.id.clone(), c.name.clone(), 0.96));
            }
        }
        // 2. Match direto na memória de descrições históricas
        for (mem_desc, (cat_id, _, _)) in &self.desc_memory {
            if mem_desc.len() >= 2 && norm.contains(mem_desc) {
                let cname = self
                    .categories
                    .iter()
                    .find(|c| &c.id == cat_id)
                    .map(|c| c.name.clone())
                    .unwrap_or_default();
                return Some((cat_id.clone(), cname, 0.92));
            }
        }
        // 3. Naive Bayes sobre tokens treinados do SQLite
        let tokens = tokenize(text);
        if tokens.is_empty() || self.total_docs == 0.0 {
            return None;
        }
        let vocab_size = (self.vocab.len() as f64).max(1.0);
        let mut best_cat: Option<String> = None;
        let mut best_score = f64::NEG_INFINITY;

        for (cat_id, doc_count) in &self.cat_doc_counts {
            let mut score = (doc_count / self.total_docs).ln();
            let token_map = self.cat_token_counts.get(cat_id);
            let total_tokens_in_cat: f64 = token_map
                .map(|m| m.values().sum())
                .unwrap_or(0.0);

            for tok in &tokens {
                let count = token_map.and_then(|m| m.get(tok)).copied().unwrap_or(0.0);
                score += ((count + 1.0) / (total_tokens_in_cat + vocab_size)).ln();
            }
            if score > best_score {
                best_score = score;
                best_cat = Some(cat_id.clone());
            }
        }

        best_cat.map(|cid| {
            let cname = self
                .categories
                .iter()
                .find(|c| c.id == cid)
                .map(|c| c.name.clone())
                .unwrap_or_default();
            (cid, cname, 0.78)
        })
    }

    fn find_accounts(&self, norm: &str) -> Vec<(String, String)> {
        let mut found = Vec::new();
        for a in &self.accounts {
            let an = normalize_pt(&a.name);
            if !an.is_empty() && norm.contains(&an) {
                found.push((a.id.clone(), a.name.clone()));
            }
        }
        found
    }

    fn find_ticker(&self, input: &str) -> Option<String> {
        let upper = input.to_uppercase();
        for p in &self.positions {
            let tk = p.ticker.to_uppercase();
            if upper.split(|c: char| !c.is_alphanumeric() && c != '-' && c != '.').any(|w| w == tk) {
                return Some(p.ticker.clone());
            }
            if let Some(nome) = &p.nome {
                if normalize_pt(input).contains(&normalize_pt(nome)) {
                    return Some(p.ticker.clone());
                }
            }
        }
        for known in ["BTC", "ETH", "SOL", "VUAA", "VWCE", "IWDA", "SPY", "AAPL", "MSFT"] {
            if upper.split(|c: char| !c.is_alphanumeric()).any(|w| w == known) {
                return Some(known.into());
            }
        }
        None
    }

    pub fn parse_internal(&self, input: &str) -> ParsedCommand {
        let norm = normalize_pt(input).trim().to_string();
        let nums = extract_numbers(input);
        let amount = nums.first().copied();
        let amount2 = nums.get(1).copied();
        let (date_ref, period) = extract_date_period(&norm);
        let accs = self.find_accounts(&norm);
        let ticker = self.find_ticker(input);
        let pred_cat = self.predict_category(input);

        let mut cmd = ParsedCommand {
            intent: "unknown".into(),
            confidence: 0.5,
            amount,
            amount2,
            date_ref,
            period,
            description: None,
            category_id: pred_cat.as_ref().map(|c| c.0.clone()),
            category_name: pred_cat.as_ref().map(|c| c.1.clone()),
            account_id: accs.first().map(|a| a.0.clone()),
            account_name: accs.first().map(|a| a.1.clone()),
            to_account_id: accs.get(1).map(|a| a.0.clone()),
            to_account_name: accs.get(1).map(|a| a.1.clone()),
            ticker,
            route: None,
            tab: None,
            param_key: None,
            explanation: String::new(),
        };

        // 1. Ações de Sistema & Navegação
        if norm.contains("privacidade") || norm.contains("esconder valores") || norm.contains("ocultar valores") {
            cmd.intent = "toggle_privacy".into();
            cmd.confidence = 0.95;
            cmd.explanation = "Alternar modo de privacidade (ocultar/mostrar valores).".into();
            return cmd;
        }
        if norm.contains("tema claro") || norm.contains("modo claro") || norm.contains("tema escuro") || norm.contains("modo escuro") {
            cmd.intent = "toggle_theme".into();
            cmd.confidence = 0.95;
            cmd.param_key = Some(if norm.contains("claro") { "light".into() } else { "dark".into() });
            cmd.explanation = "Alterar tema visual da aplicação.".into();
            return cmd;
        }
        if norm.contains("exportar pdf") || norm.contains("relatorio pdf") {
            cmd.intent = "export_pdf".into();
            cmd.confidence = 0.95;
            cmd.explanation = "Exportar relatório financeiro em PDF.".into();
            return cmd;
        }
        if norm.contains("backup") && (norm.contains("exportar") || norm.contains("criar") || norm.contains("fazer")) {
            cmd.intent = "export_backup".into();
            cmd.confidence = 0.95;
            cmd.explanation = "Exportar backup encriptado.".into();
            return cmd;
        }
        if norm.starts_with("abre ") || norm.starts_with("abrir ") || norm.starts_with("ir para ") || norm.starts_with("vai para ") || norm.starts_with("mostrar pagina") {
            cmd.intent = "navigate".into();
            cmd.confidence = 0.94;
            if norm.contains("movimento") || norm.contains("despesa") || norm.contains("transac") {
                cmd.route = Some("/movimentos".into());
            } else if norm.contains("portfolio") || norm.contains("carteira") || norm.contains("fiscal") {
                cmd.route = Some("/portfolio".into());
                if norm.contains("fiscal") || norm.contains("irs") {
                    cmd.tab = Some("fiscalidade".into());
                } else if norm.contains("alocacao") || norm.contains("risco") || norm.contains("rebalance") {
                    cmd.tab = Some("alocacao".into());
                }
            } else if norm.contains("auditoria") || norm.contains("tracker") {
                cmd.route = Some("/tracker".into());
            } else if norm.contains("plano") || norm.contains("fire") {
                cmd.route = Some("/plano".into());
            } else if norm.contains("pens") || norm.contains("reforma") {
                cmd.route = Some("/pensoes".into());
            } else if norm.contains("config") || norm.contains("definicoes") {
                cmd.route = Some("/configuracoes".into());
            } else {
                cmd.route = Some("/".into());
            }
            cmd.explanation = "Navegar para a página solicitada.".into();
            return cmd;
        }

        // 2. Portfólio: Preços, Rebalanceamento, Compra/Venda, Stress Test, Ciclo, IRS
        if norm.contains("atualiza") && norm.contains("preco") {
            cmd.intent = "refresh_prices".into();
            cmd.confidence = 0.95;
            cmd.explanation = "Atualizar cotações de mercado do portfólio.".into();
            return cmd;
        }
        if norm.contains("rebalance") || (norm.contains("distribu") && amount.is_some()) {
            cmd.intent = "simulate_rebalance".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Simular Smart Rebalance por aporte sem vendas.".into();
            return cmd;
        }
        if (norm.contains("comprei") || norm.contains("comprar") || norm.contains("vendi") || norm.contains("vender")) && cmd.ticker.is_some() {
            cmd.intent = if norm.contains("vend") { "portfolio_sell".into() } else { "portfolio_buy".into() };
            cmd.confidence = 0.92;
            cmd.explanation = "Registar operação de compra/venda no portfólio.".into();
            return cmd;
        }
        if norm.contains("stress test") || norm.contains("choque") || norm.contains("crash") {
            cmd.intent = "query_stress_test".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Simular impacto de choques históricos na carteira.".into();
            return cmd;
        }
        if norm.contains("ciclo") && norm.contains("crypto") {
            cmd.intent = "query_crypto_cycle".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Consultar fase atual do ciclo de 4 anos de Crypto.".into();
            return cmd;
        }
        if norm.contains("irs") || norm.contains("mais-valia") || norm.contains("mais valia") || norm.contains("365") {
            cmd.intent = "query_tax_irs".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Analisar exposição fiscal IRS e lotes isentos (>= 365 dias).".into();
            return cmd;
        }

        // 3. Pensões PT & Amortizar vs Investir
        if norm.contains("amortiz") && (norm.contains("invest") || norm.contains("sp 500") || norm.contains("s&p")) {
            cmd.intent = "simulate_mortgage_vs_sp500".into();
            cmd.confidence = 0.93;
            cmd.explanation = "Comparar amortização de crédito habitação vs investir no S&P 500.".into();
            return cmd;
        }
        if norm.contains("pensao") || norm.contains("reforma") || norm.contains("seguranca social") {
            cmd.intent = "query_pension".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Consultar simulação de reforma em Portugal.".into();
            return cmd;
        }

        // 4. Auditoria Mensal (Tracker) & Plano FIRE
        if norm.contains("sincroniz") && (norm.contains("auditoria") || norm.contains("tracker") || norm.contains("sqlite")) {
            cmd.intent = "sync_tracker".into();
            cmd.confidence = 0.93;
            cmd.explanation = "Auto-preencher Auditoria Mensal com dados do SQLite.".into();
            return cmd;
        }
        if (norm.contains("altera") || norm.contains("muda") || norm.contains("define")) && (norm.contains("salario") || norm.contains("ordenado") || norm.contains("despesa") || norm.contains("alvo")) && amount.is_some() {
            cmd.intent = "update_plan_param".into();
            cmd.confidence = 0.88;
            if norm.contains("salario") || norm.contains("ordenado") {
                cmd.param_key = Some("sal".into());
            } else if norm.contains("despesa") {
                cmd.param_key = Some("desp".into());
            } else if norm.contains("fundo") || norm.contains("maneio") {
                cmd.param_key = Some("fm_t".into());
            } else if norm.contains("carro") {
                cmd.param_key = Some("car_t".into());
            } else if norm.contains("casa") {
                cmd.param_key = Some("casa_v".into());
            }
            cmd.explanation = "Atualizar parâmetro do Plano Financeiro.".into();
            return cmd;
        }
        if norm.contains("impacto") && norm.contains("fire") {
            cmd.intent = "query_fire_impact".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Calcular impacto no alvo FIRE (Regra dos 4%).".into();
            return cmd;
        }
        if norm.contains("fire") || norm.contains("independencia") || norm.contains("runway") {
            cmd.intent = "query_fire_status".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Consultar progresso FIRE, velocidade e runway líquido.".into();
            return cmd;
        }

        // 5. Orçamentos, Regras, Metas, Transferências
        if (norm.contains("orcamento") || norm.contains("teto") || norm.contains("limite")) && (norm.contains("defin") || norm.contains("mud") || norm.contains("alter") || norm.contains("coloc") || norm.contains("poe")) && amount.is_some() {
            cmd.intent = "update_budget".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Atualizar orçamento mensal de categoria no SQLite.".into();
            return cmd;
        }
        if norm.contains("orcamento") || norm.contains("ritmo") || norm.contains("posso gastar") {
            cmd.intent = "query_budget".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Consultar estado dos orçamentos e ritmo diário disponível.".into();
            return cmd;
        }
        if norm.contains("transfer") && amount.is_some() {
            cmd.intent = "add_transfer".into();
            cmd.confidence = 0.93;
            cmd.explanation = "Registar transferência entre contas no SQLite.".into();
            return cmd;
        }
        if (norm.contains("apaga") || norm.contains("revert") || norm.contains("elimina") || norm.contains("anula")) && (norm.contains("ultimo") || norm.contains("ultima") || norm.contains("movimento")) {
            cmd.intent = "delete_last_tx".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Reverter o último movimento registado no SQLite.".into();
            return cmd;
        }

        // 6. Consultas Analíticas (Saldos, Liquidez, Gastos, Recorrências, Património)
        if norm.contains("saldo") || norm.contains("liquidez") || norm.contains("quanto tenho") {
            cmd.intent = "query_balances".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Consultar saldos das contas SQLite e liquidez à ordem.".into();
            return cmd;
        }
        if norm.contains("patrimonio") || norm.contains("net worth") || norm.contains("resumo") {
            cmd.intent = "query_net_worth".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Consultar resumo executivo do património líquido.".into();
            return cmd;
        }
        if norm.contains("recorren") || norm.contains("subscric") || norm.contains("fixo") {
            cmd.intent = "query_recurring".into();
            cmd.confidence = 0.90;
            cmd.explanation = "Analisar despesas recorrentes, subscrições e custo anual.".into();
            return cmd;
        }
        if norm.contains("quanto gastei") || norm.contains("total gasto") || norm.contains("despesas de") || norm.contains("top ") || norm.contains("compara") {
            cmd.intent = "query_spending".into();
            cmd.confidence = 0.92;
            cmd.explanation = "Consultar e comparar despesas no SQLite.".into();
            return cmd;
        }

        // 7. Registo de Movimento (Despesa / Receita / Poupança / Investimento)
        if amount.is_some() {
            let is_income = norm.contains("recebi") || norm.contains("receita") || norm.contains("salario") || norm.contains("ordenado") || norm.contains("entrou");
            let is_savings = norm.contains("poupe") || norm.contains("poupanca") || norm.contains("guardei");
            let is_inv = norm.contains("investi") || norm.contains("aporte") || norm.contains("investimento");
            cmd.intent = if is_income {
                "add_income".into()
            } else if is_savings {
                "add_savings".into()
            } else if is_inv {
                "add_investment".into()
            } else {
                "add_expense".into()
            };
            cmd.confidence = pred_cat.as_ref().map(|c| c.2).unwrap_or(0.85);
            // Extrair descrição limpa removendo verbos de ação e números
            let cleaned_tokens: Vec<String> = tokenize(input)
                .into_iter()
                .filter(|t| {
                    !["regista", "registar", "adiciona", "adicionar", "gastei", "paguei", "recebi", "hoje", "ontem", "anteontem", "conta", "ordem"].contains(&t.as_str())
                        && t.parse::<f64>().is_err()
                })
                .collect();
            if !cleaned_tokens.is_empty() {
                let mut desc = cleaned_tokens.join(" ");
                if let Some(first) = desc.get_mut(0..1) {
                    first.make_ascii_uppercase();
                }
                cmd.description = Some(desc);
            }
            cmd.explanation = "Registar novo movimento na base de dados SQLite.".into();
            return cmd;
        }

        cmd.intent = "help".into();
        cmd.confidence = 0.4;
        cmd.explanation = "Não reconheci o pedido com clareza. Mostra exemplos de comandos.".into();
        cmd
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_expense_and_ml_categorization() {
        let mut engine = VeltroCopilotEngine::new();
        let cats = r#"[{"id":"c1","name":"Café","type":"expense"},{"id":"c2","name":"Carro","type":"expense"}]"#;
        let accs = r#"[{"id":"a1","name":"Conta à Ordem","type":"checking"}]"#;
        let txs = r#"[{"description":"Gasóleo","category":"c2","account_id":"a1","type":"expense","amount":40.0},{"description":"Café","category":"c1","account_id":"a1","type":"expense","amount":2.5}]"#;
        engine.train(txs, cats, accs, "[]");

        let res = engine.parse_internal("Gastei 45,50€ em gasoleo hoje na Conta à Ordem");
        assert_eq!(res.intent, "add_expense");
        assert_eq!(res.amount, Some(45.5));
        assert_eq!(res.category_id.as_deref(), Some("c2"));
        assert_eq!(res.account_id.as_deref(), Some("a1"));
        assert_eq!(res.date_ref.as_deref(), Some("today"));
    }

    #[test]
    fn test_queries_and_actions() {
        let engine = VeltroCopilotEngine::new();
        assert_eq!(engine.parse_internal("Quanto gastei em Gasóleo este ano?").intent, "query_spending");
        assert_eq!(engine.parse_internal("Simula distribuir 500€ no portfólio").intent, "simulate_rebalance");
        assert_eq!(engine.parse_internal("Abre a aba fiscalidade do portfólio").intent, "navigate");
        assert_eq!(engine.parse_internal("Ativa modo privacidade").intent, "toggle_privacy");
    }
}
