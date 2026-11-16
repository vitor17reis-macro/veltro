export type CurrencyCode = "EUR" | "USD" | "GBP" | "BRL" | "CHF"

export interface Currency {
  code: CurrencyCode
  name: string
  symbol: string
  locale: string
}

export const CURRENCIES: Currency[] = [
  { code: "EUR", name: "Euro", symbol: "€", locale: "pt-PT" },
  { code: "USD", name: "Dólar Americano", symbol: "$", locale: "en-US" },
  { code: "GBP", name: "Libra Esterlina", symbol: "£", locale: "en-GB" },
  { code: "BRL", name: "Real Brasileiro", symbol: "R$", locale: "pt-BR" },
  { code: "CHF", name: "Franco Suíço", symbol: "Fr", locale: "de-CH" },
]

export function formatCurrency(amount: number, currencyCode: CurrencyCode = "EUR"): string {
  const currency = CURRENCIES.find((c) => c.code === currencyCode) || CURRENCIES[0]
  return amount.toLocaleString(currency.locale, {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}


export function getCurrencySymbol(currencyCode: CurrencyCode): string {
  return CURRENCIES.find((c) => c.code === currencyCode)?.symbol || "€"
}
