import { describe, it } from "node:test"
import assert from "node:assert/strict"

import {
  unitsToDurationMonths,
  toMonthKey,
  computeAmortizationSlices,
  buildAmortizedMonthlyMap,
  applyStressTest,
  futureValue,
  computeEmergencyFund,
  computeSustainability,
} from "../lib/amortization.ts"

import { emergencyCoveredBalance } from "../lib/emergency-fund.ts"

describe("Motor de Amortização (lib/amortization.ts)", () => {
  describe("unitsToDurationMonths", () => {
    it("dado_unidade_meses_quando_convertido_entao_mantem_valor", () => {
      assert.equal(unitsToDurationMonths(12, "months"), 12)
    })

    it("dado_unidade_anos_quando_convertido_entao_multiplica_por_12", () => {
      assert.equal(unitsToDurationMonths(2, "years"), 24)
    })

    it("dado_unidade_semanas_quando_convertido_entao_calcula_proporcao_comercial", () => {
      const expected = (4 * 7) / 30.44
      assert.equal(unitsToDurationMonths(4, "weeks"), expected)
    })

    it("dado_unidade_quinzenas_quando_convertido_entao_calcula_proporcao_comercial", () => {
      const expected = (2 * 15) / 30.44
      assert.equal(unitsToDurationMonths(2, "fortnights"), expected)
    })

    it("dado_unidade_dias_quando_convertido_entao_divide_por_mes_comercial", () => {
      assert.equal(unitsToDurationMonths(30.44, "days"), 1)
    })
  })

  describe("toMonthKey", () => {
    it("dado_data_valida_quando_formatada_entao_retorna_ano_mes_com_padding", () => {
      assert.equal(toMonthKey(new Date(2025, 0, 15)), "2025-01")
      assert.equal(toMonthKey(new Date(2025, 11, 31)), "2025-12")
    })
  })

  describe("computeAmortizationSlices", () => {
    it("dado_despesa_anual_inicio_mes_quando_amortizada_entao_fatias_somam_total_exato", () => {
      const input = {
        startDate: "2025-01-01",
        totalAmount: 1200,
        unitType: "months",
        totalUnits: 12,
      }

      const slices = computeAmortizationSlices(input)

      assert.ok(slices.length > 0)
      assert.equal(slices[0].isOrigin, true)
      assert.equal(slices[slices.length - 1].isLast, true)

      const totalAllocated = parseFloat(slices.reduce((sum, s) => sum + s.amount, 0).toFixed(2))
      assert.equal(totalAllocated, 1200)

      slices.forEach((slice, idx) => {
        assert.equal(slice.index, idx)
        assert.equal(slice.totalSlices, slices.length)
      })
    })

    it("dado_despesa_meio_do_mes_quando_amortizada_entao_aplica_pro_rata_e_conserva_soma", () => {
      const input = {
        startDate: "2025-03-15",
        totalAmount: 600,
        unitType: "months",
        totalUnits: 6,
      }

      const slices = computeAmortizationSlices(input)

      assert.ok(slices.length >= 6)
      const totalAllocated = parseFloat(slices.reduce((sum, s) => sum + s.amount, 0).toFixed(2))
      assert.equal(totalAllocated, 600)
    })
  })

  describe("buildAmortizedMonthlyMap", () => {
    it("dado_mapa_mensal_e_transacao_amortizada_quando_aplicada_mascara_entao_subtrai_origem_e_distribui_fatias", () => {
      const rawMap = new Map()
      rawMap.set("2025-01", { income: 2000, expense: 1200, savings: 0, investment: 0 })
      rawMap.set("2025-02", { income: 2000, expense: 0, savings: 0, investment: 0 })

      const amortizedTxs = [
        {
          id: "tx-1",
          date: "2025-01-01",
          description: "Seguro Auto",
          amount: 1200,
          type: "expense",
          category: "Transportes",
          isAmortized: true,
          amortizationType: "pro-rata",
          unitType: "months",
          totalUnits: 12,
          amortizationStart: "2025-01-01",
        },
      ]

      const result = buildAmortizedMonthlyMap(rawMap, amortizedTxs)

      assert.equal(rawMap.get("2025-01").expense, 1200)

      const janBucket = result.get("2025-01")
      assert.ok(janBucket.expense < 1200)
      assert.ok(janBucket.expense > 0)

      const febBucket = result.get("2025-02")
      assert.ok(febBucket.expense > 0)
    })
  })

  describe("applyStressTest", () => {
    it("dado_orcamento_mensal_quando_aplicado_stress_test_entao_reduz_rendimento_20_porcento_e_aumenta_despesa_10_porcento", () => {
      const original = {
        income: 2000,
        expense: 1000,
        savings: 300,
        investment: 200,
      }

      const stressed = applyStressTest(original)

      assert.equal(stressed.income, 1600)
      assert.equal(stressed.expense, 1100)
      assert.equal(stressed.savings, 300)
      assert.equal(stressed.investment, 200)
    })
  })

  describe("futureValue", () => {
    it("dado_capital_taxa_e_anos_quando_calculado_juro_composto_entao_retorna_valor_futuro_com_arredondamento", () => {
      const fv = futureValue(1000, 0.05, 10)
      assert.equal(fv, 1628.89)

      const fvZero = futureValue(500, 0, 5)
      assert.equal(fvZero, 500)
    })
  })

  describe("computeSustainability", () => {
    it("dado_rendimento_zero_ou_negativo_quando_calculada_sustentabilidade_entao_retorna_racio_1_e_status_red", () => {
      const resultZero = computeSustainability(500, 0)
      assert.deepEqual(resultZero, { ratio: 1, status: "red" })

      const resultNeg = computeSustainability(500, -100)
      assert.deepEqual(resultNeg, { ratio: 1, status: "red" })
    })

    it("dado_despesa_inferior_a_70_porcento_quando_calculada_sustentabilidade_entao_retorna_status_green", () => {
      const result = computeSustainability(600, 1000)
      assert.equal(result.ratio, 0.6)
      assert.equal(result.status, "green")
    })

    it("dado_despesa_entre_70_e_90_porcento_quando_calculada_sustentabilidade_entao_retorna_status_yellow", () => {
      const result = computeSustainability(800, 1000)
      assert.equal(result.ratio, 0.8)
      assert.equal(result.status, "yellow")
    })

    it("dado_despesa_superior_a_90_porcento_quando_calculada_sustentabilidade_entao_retorna_status_red", () => {
      const result = computeSustainability(950, 1000)
      assert.equal(result.ratio, 0.95)
      assert.equal(result.status, "red")
    })
  })

  describe("computeEmergencyFund", () => {
    it("dado_mapa_vazio_quando_calculado_fundo_emergencia_entao_retorna_zeros", () => {
      const emptyMap = new Map()
      const result = computeEmergencyFund(emptyMap, 6, 6)
      assert.deepEqual(result, { monthlyCost: 0, target: 0 })
    })

    it("dado_historico_despesas_ultimos_meses_quando_calculado_entao_retorna_media_e_alvo_reserva", () => {
      const map = new Map()
      const now = new Date()

      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const key = toMonthKey(d)
        map.set(key, { income: 2500, expense: 1200, savings: 300, investment: 200 })
      }

      const result = computeEmergencyFund(map, 6, 6)
      assert.equal(result.monthlyCost, 1200)
      assert.equal(result.target, 7200)
    })
  })
})

describe("Fundo de Emergência (lib/emergency-fund.ts)", () => {
  it("dado_contas_diversas_quando_calculado_saldo_coberto_entao_inclui_apenas_ordem_numerario_e_poupanca", () => {
    const accounts = [
      { id: "1", name: "Conta À Ordem", type: "checking", balance: 1500 },
      { id: "2", name: "Numerário Carteira", type: "cash", balance: 120 },
      { id: "3", name: "Conta Poupança", type: "savings", balance: 4000 },
      { id: "4", name: "PPR / ETF", type: "investment", balance: 12000 },
      { id: "5", name: "Cartão de Crédito", type: "credit", balance: -300 },
    ]

    const balance = emergencyCoveredBalance(accounts)
    assert.equal(balance, 5620)
  })

  it("dado_lista_sem_contas_elegiveis_quando_calculado_saldo_coberto_entao_retorna_zero", () => {
    const accounts = [
      { id: "1", name: "Investimento Ações", type: "investment", balance: 5000 },
    ]
    assert.equal(emergencyCoveredBalance(accounts), 0)
  })
})
