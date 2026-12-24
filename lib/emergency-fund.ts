import type { Account } from "@/lib/types"

/**
 * Definição única de "Fundo de Emergência" na app: dinheiro acessível em dias.
 * Conta À Ordem + Numerário + Poupança. Investimentos ficam de fora (oscilam / demoram a resgatar).
 * O alvo é sempre N meses de DESPESAS (não inclui contribuições para poupança/investimento).
 */
export function emergencyCoveredBalance(accounts: Account[]): number {
  return accounts
    .filter(a => a.type === "checking" || a.type === "cash" || a.type === "savings")
    .reduce((s, a) => s + (Number(a.balance) || 0), 0)
}
