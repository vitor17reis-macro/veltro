import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const root = process.cwd()
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

test("analise e saude usam lazy-load com next/dynamic (ssr: false)", () => {
  for (const page of ["app/(dashboard)/analise/page.tsx", "app/(dashboard)/saude/page.tsx"]) {
    const src = read(page)
    assert.match(src, /import dynamic from ["']next\/dynamic["']/)
    assert.match(src, /ssr:\s*false/)
  }
})

test("subscriptions-view nao instancia AreaChart nem ResponsiveContainer em loop", () => {
  const src = read("components/views/subscriptions-view.tsx")
  assert.doesNotMatch(src, /AreaChart/)
  assert.doesNotMatch(src, /ResponsiveContainer/)
})

test("lib/db.ts define tabela rules e indices compostos de performance", () => {
  const src = read("lib/db.ts")
  assert.match(src, /CREATE TABLE IF NOT EXISTS rules/)
  assert.match(src, /idx_transactions_category/)
  assert.match(src, /idx_transactions_account/)
})

test("app/api/data/route.ts nao usa INSERT OR REPLACE e suporta rules", () => {
  const src = read("app/api/data/route.ts")
  assert.doesNotMatch(src, /INSERT OR REPLACE INTO/)
  assert.match(src, /table === ["']rules["']/)
})

test("app/api/backup/route.ts usa wal_checkpoint e db.backup()", () => {
  const src = read("app/api/backup/route.ts")
  assert.match(src, /wal_checkpoint\(PASSIVE\)/)
  assert.match(src, /db\.backup\(/)
})

test("next.config.mjs nao ignora erros de TypeScript no build", () => {
  const src = read("next.config.mjs")
  assert.doesNotMatch(src, /ignoreBuildErrors:\s*true/)
})

test("history-view.tsx pagina linhas com visibleLimit", () => {
  const src = read("components/views/history-view.tsx")
  assert.match(src, /visibleLimit/)
})

test("app/api/data/route.ts atualiza saldo da conta atomicamente na transacao", () => {
  const src = read("app/api/data/route.ts")
  assert.match(src, /UPDATE accounts SET balance = balance/)
})

test("dashboard-view.tsx expoe Runway e Alertas Preditivos", () => {
  const src = read("components/views/dashboard-view.tsx")
  assert.match(src, /computeEmergencyFund/)
  assert.match(src, /computeBurnRates/)
})
