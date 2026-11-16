import { describe, it, before, after } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import net from "node:net"
import { spawn } from "node:child_process"

const ROOT_DIR = process.cwd()

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on("error", reject)
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address()
      const port = typeof addr === "object" && addr ? addr.port : 0
      srv.close((err) => (err ? reject(err) : resolve(port)))
    })
  })
}

async function waitForServer(baseUrl, child, logs, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next server exited prematurely (${child.exitCode}):\n${logs.join("")}`)
    }
    try {
      const res = await fetch(`${baseUrl}/api/data`)
      if (res.ok) return
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`Timed out waiting for Next server at ${baseUrl}:\n${logs.join("")}`)
}

describe("API Integration (/api/data & /api/backup + SQLite)", () => {
  let tmpDir
  let dbPath
  let backupDir
  let port
  let baseUrl
  let serverProc
  const logs = []

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cashboard-api-test-"))
    dbPath = path.join(tmpDir, "test.db")
    backupDir = path.join(tmpDir, "backups")
    port = await getFreePort()
    baseUrl = `http://127.0.0.1:${port}`

    const nextBin = path.join(ROOT_DIR, "node_modules", ".bin", "next")
    const hasBuild = fs.existsSync(path.join(ROOT_DIR, ".next", "BUILD_ID"))
    const mode = hasBuild ? "start" : "dev"

    serverProc = spawn(nextBin, [mode, "-H", "127.0.0.1", "-p", String(port)], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        CASHBOARD_DB_PATH: dbPath,
        CASHBOARD_BACKUP_DIR: backupDir,
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    })

    serverProc.stdout.on("data", (d) => logs.push(d.toString()))
    serverProc.stderr.on("data", (d) => logs.push(d.toString()))

    await waitForServer(baseUrl, serverProc, logs)
  })

  after(async () => {
    if (serverProc && serverProc.exitCode === null) {
      serverProc.kill("SIGTERM")
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (serverProc.exitCode === null) serverProc.kill("SIGKILL")
          resolve()
        }, 3000)
        serverProc.once("exit", () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("dado_origin_externa_quando_post_data_ou_backup_entao_rejeita_403_csrf", async () => {
    const resData = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ table: "accounts", action: "insert", data: { name: "X", type: "checking", balance: 10 } }),
    })
    assert.equal(resData.status, 403)

    const resBackup = await fetch(`${baseUrl}/api/backup`, {
      method: "POST",
      headers: { Origin: "https://evil.example.com" },
    })
    assert.equal(resBackup.status, 403)
  })

  it("dado_conta_e_transacoes_quando_inseridas_e_revertidas_entao_saldo_atualiza_atomica_e_precisamente", async () => {
    const accRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "accounts",
        action: "insert",
        data: { name: "Conta Teste", type: "checking", balance: 100 },
      }),
    })
    assert.equal(accRes.status, 200)
    const { id: accountId } = await accRes.json()
    assert.ok(accountId)

    const txRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "transactions",
        action: "insert",
        data: {
          account_id: accountId,
          amount: 33.33,
          type: "expense",
          category: "food",
          description: "Supermercado",
          date: "2026-11-10",
        },
      }),
    })
    assert.equal(txRes.status, 200)
    const { id: txId } = await txRes.json()
    assert.ok(txId)

    let dataRes = await fetch(`${baseUrl}/api/data`)
    assert.equal(dataRes.status, 200)
    let payload = await dataRes.json()
    const accAfterExpense = payload.accounts.find((a) => a.id === accountId)
    assert.ok(accAfterExpense)
    assert.equal(Math.round(accAfterExpense.balance * 100) / 100, 66.67)

    const delRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "transactions",
        action: "delete",
        data: { id: txId },
      }),
    })
    assert.equal(delRes.status, 200)

    dataRes = await fetch(`${baseUrl}/api/data`)
    payload = await dataRes.json()
    const accAfterDelete = payload.accounts.find((a) => a.id === accountId)
    assert.equal(accAfterDelete.balance, 100)
    assert.equal(payload.transactions.some((t) => t.id === txId), false)
  })

  it("dado_regra_automacao_quando_crud_entao_persiste_em_sqlite", async () => {
    const createRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "rules",
        action: "insert",
        data: { name: "Regra Galp", keyword: "galp", categoryId: "transport", isActive: true },
      }),
    })
    assert.equal(createRes.status, 200)
    const { id: ruleId } = await createRes.json()
    assert.ok(ruleId)

    let data = await (await fetch(`${baseUrl}/api/data`)).json()
    let rule = data.rules.find((r) => r.id === ruleId)
    assert.ok(rule)
    assert.equal(rule.condition_value, "galp")
    assert.equal(rule.action_value, "transport")
    assert.equal(rule.is_active, 1)

    const updateRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "rules",
        action: "update",
        data: { id: ruleId, name: "Regra Combustível", keyword: "bp", categoryId: "transport", isActive: false },
      }),
    })
    assert.equal(updateRes.status, 200)

    data = await (await fetch(`${baseUrl}/api/data`)).json()
    rule = data.rules.find((r) => r.id === ruleId)
    assert.equal(rule.name, "Regra Combustível")
    assert.equal(rule.condition_value, "bp")
    assert.equal(rule.is_active, 0)

    const deleteRes = await fetch(`${baseUrl}/api/data`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({
        table: "rules",
        action: "delete",
        data: { id: ruleId },
      }),
    })
    assert.equal(deleteRes.status, 200)

    data = await (await fetch(`${baseUrl}/api/data`)).json()
    assert.equal(data.rules.some((r) => r.id === ruleId), false)
  })

  it("dado_bd_isolada_quando_post_e_get_backup_entao_cria_e_lista_snapshot", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/backup`)
    assert.equal(emptyRes.status, 200)
    const emptyPayload = await emptyRes.json()
    assert.deepEqual(emptyPayload.backups, [])

    const createBackup = await fetch(`${baseUrl}/api/backup`, {
      method: "POST",
      headers: { Origin: baseUrl },
    })
    assert.equal(createBackup.status, 200)
    const created = await createBackup.json()
    assert.equal(created.success, true)
    assert.equal(created.encrypted, true)
    assert.match(created.filename, /^cashboard-.*\.db\.enc$/)
    assert.ok(created.size > 0)

    const listRes = await fetch(`${baseUrl}/api/backup`)
    assert.equal(listRes.status, 200)
    const listPayload = await listRes.json()
    assert.equal(listPayload.backups.length, 1)
    assert.equal(listPayload.backups[0].filename, created.filename)
    assert.equal(listPayload.backups[0].encrypted, true)
    const encPath = path.join(backupDir, created.filename)
    assert.ok(fs.existsSync(encPath))
    const header = fs.readFileSync(encPath).subarray(0, 15).toString("utf8")
    assert.notEqual(header, "SQLite format 3")
  })
})
