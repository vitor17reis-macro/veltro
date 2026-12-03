export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

import { NextResponse } from "next/server"
import { getDb, OFFLINE_USER_ID } from "@/lib/db"

export async function GET() {
  const db = getDb()
  const accounts = db.prepare("SELECT * FROM accounts WHERE user_id = ?").all(OFFLINE_USER_ID)
  const categories = db.prepare("SELECT * FROM categories WHERE user_id = ?").all(OFFLINE_USER_ID)
  const goals = db.prepare("SELECT * FROM goals WHERE user_id = ?").all(OFFLINE_USER_ID)
  const transactions = db
    .prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC")
    .all(OFFLINE_USER_ID)
  const debts = (() => {
    try {
      return db
        .prepare("SELECT * FROM debts WHERE user_id = ? ORDER BY created_at DESC")
        .all(OFFLINE_USER_ID)
    } catch { return [] }
  })()
  const challenges = (() => {
    try {
      return db
        .prepare("SELECT * FROM challenges WHERE user_id = ? ORDER BY created_at DESC")
        .all(OFFLINE_USER_ID)
    } catch { return [] }
  })()
  const rules = (() => {
    try {
      return db
        .prepare("SELECT * FROM rules WHERE user_id = ? ORDER BY created_at DESC")
        .all(OFFLINE_USER_ID)
    } catch { return [] }
  })()
  return NextResponse.json({ accounts, categories, goals, transactions, debts, challenges, rules })
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (origin && !origin.startsWith("http://localhost:") && !origin.startsWith("http://127.0.0.1:")) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const db = getDb()
  const { table, action, data } = await request.json()
  const id = data.id || crypto.randomUUID()
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

  if (action === "insert") {
    db.transaction(() => {
    if (table === "transactions") {
      db.prepare(`
        INSERT INTO transactions
          (id, user_id, account_id, amount, type, category, description, date,
           is_recurring, recurring_interval, goal_id, rule_id, to_account_id,
           notes, tags,
           is_amortized, amortization_type, total_units, unit_type, amortization_start)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(
        id, OFFLINE_USER_ID,
        data.account_id || null,
        data.amount, data.type, data.category,
        data.description || null, data.date,
        data.is_recurring ? 1 : 0,
        data.recurring_interval || null,
        data.goal_id || null,
        data.rule_id || null,
        data.to_account_id || null,
        data.notes || null,
        data.tags || null,
        // Amortização
        data.is_amortized ? 1 : 0,
        data.amortization_type || null,
        data.total_units ?? null,
        data.unit_type || null,
        data.amortization_start || null,
      )
      // Atualizar saldo da(s) conta(s) atomicamente na mesma transação SQLite
      const amt = Number(data.amount) || 0
      if (data.account_id && amt !== 0) {
        if (data.type === "income") {
          db.prepare(`UPDATE accounts SET balance = balance + ? WHERE id = ? AND user_id = ?`).run(amt, data.account_id, OFFLINE_USER_ID)
        } else if (["expense", "savings", "investment", "transfer"].includes(data.type)) {
          db.prepare(`UPDATE accounts SET balance = balance - ? WHERE id = ? AND user_id = ?`).run(amt, data.account_id, OFFLINE_USER_ID)
        }
      }
      if (data.to_account_id && amt !== 0) {
        db.prepare(`UPDATE accounts SET balance = balance + ? WHERE id = ? AND user_id = ?`).run(amt, data.to_account_id, OFFLINE_USER_ID)
      }
    } else if (table === "accounts") {
      db.prepare(
        `INSERT INTO accounts (id,user_id,name,type,balance,color,icon) VALUES (?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name, data.type, data.balance || 0, data.color || null, data.icon || null)
    } else if (table === "goals") {
      db.prepare(
        `INSERT INTO goals (id,user_id,name,target_amount,current_amount,deadline,color,icon) VALUES (?,?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name, data.target_amount, data.current_amount || 0, data.deadline || null, data.color || null, data.icon || null)
    } else if (table === "categories") {
      db.prepare(
        `INSERT INTO categories (id,user_id,name,type,color,icon,budget,is_custom,is_essential) VALUES (?,?,?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name, data.type, data.color || null, data.icon || null, data.budget || 0, data.is_custom ? 1 : 0, data.is_essential ? 1 : 0)
    } else if (table === "debts") {
      db.prepare(
        `INSERT INTO debts (id,user_id,name,amount,remaining,type,person,due_date,interest_rate,notes,is_owed_to_me) VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name, data.amount, data.remaining || data.amount, data.type || "personal", data.person || null, data.due_date || null, data.interest_rate || 0, data.notes || null, data.is_owed_to_me ? 1 : 0)
    } else if (table === "challenges") {
      db.prepare(
        `INSERT INTO challenges (id,user_id,name,description,type,target_value,start_date,end_date,is_active) VALUES (?,?,?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name, data.description || null, data.type, data.target_value || null, data.start_date, data.end_date, data.is_active !== false ? 1 : 0)
    } else if (table === "rules") {
      const condField = data.condition?.field || data.conditionField || "description"
      const condOp = data.condition?.operator || data.conditionOperator || "contains"
      const condVal = String(data.condition?.value ?? data.keyword ?? data.conditionValue ?? "")
      const actType = data.action?.type || data.actionType || "category"
      const actVal = String(data.action?.categoryId ?? data.categoryId ?? data.actionValue ?? "")
      db.prepare(
        `INSERT INTO rules (id,user_id,name,condition_field,condition_operator,condition_value,action_type,action_value,is_active) VALUES (?,?,?,?,?,?,?,?,?)`
      ).run(id, OFFLINE_USER_ID, data.name || "Regra", condField, condOp, condVal, actType, actVal, data.isActive !== false ? 1 : 0)
    }
    })()
    return NextResponse.json({ id })
  }

  if (action === "update") {
    if (table === "accounts") {
      db.prepare(
        `UPDATE accounts SET name=?,type=?,balance=?,color=?,icon=? WHERE id=?`
      ).run(data.name, data.type, data.balance, data.color || null, data.icon || null, data.id)
    } else if (table === "goals") {
      db.prepare(
        `UPDATE goals SET name=?,target_amount=?,current_amount=?,deadline=?,color=?,icon=? WHERE id=?`
      ).run(data.name, data.target_amount, data.current_amount, data.deadline || null, data.color || null, data.icon || null, data.id)
    } else if (table === "categories") {
      db.prepare(
        `UPDATE categories SET name=?,type=?,color=?,icon=?,budget=?,is_essential=? WHERE id=?`
      ).run(data.name, data.type, data.color || null, data.icon || null, data.budget || 0, data.is_essential ? 1 : 0, data.id)
    } else if (table === "transactions") {
      db.prepare(`
        UPDATE transactions SET
          account_id=?, amount=?, type=?, category=?, description=?, date=?,
          is_recurring=?, recurring_interval=?, goal_id=?, rule_id=?, to_account_id=?, notes=?, tags=?,
          is_amortized=?, amortization_type=?, total_units=?, unit_type=?, amortization_start=?
        WHERE id=?
      `).run(
        data.account_id || null,
        data.amount, data.type, data.category,
        data.description || null, data.date,
        data.is_recurring ? 1 : 0,
        data.recurring_interval || null,
        data.goal_id || null,
        data.rule_id || null,
        data.to_account_id || null,
        data.notes || null,
        data.tags || null,
        // Amortização
        data.is_amortized ? 1 : 0,
        data.amortization_type || null,
        data.total_units ?? null,
        data.unit_type || null,
        data.amortization_start || null,
        data.id,
      )
    } else if (table === "debts") {
      db.prepare(
        `UPDATE debts SET name=?,amount=?,remaining=?,type=?,person=?,due_date=?,interest_rate=?,notes=?,is_owed_to_me=? WHERE id=?`
      ).run(data.name, data.amount, data.remaining, data.type || "personal", data.person || null, data.due_date || null, data.interest_rate || 0, data.notes || null, data.is_owed_to_me ? 1 : 0, data.id)
    } else if (table === "challenges") {
      db.prepare(
        `UPDATE challenges SET name=?,description=?,type=?,target_value=?,start_date=?,end_date=?,is_active=? WHERE id=?`
      ).run(data.name, data.description || null, data.type, data.target_value || null, data.start_date, data.end_date, data.is_active ? 1 : 0, data.id)
    } else if (table === "rules") {
      const condVal = String(data.condition?.value ?? data.keyword ?? data.conditionValue ?? "")
      const actVal = String(data.action?.categoryId ?? data.categoryId ?? data.actionValue ?? "")
      db.prepare(
        `UPDATE rules SET name=COALESCE(?,name), condition_value=CASE WHEN ?!='' THEN ? ELSE condition_value END, action_value=CASE WHEN ?!='' THEN ? ELSE action_value END, is_active=COALESCE(?,is_active) WHERE id=? AND user_id=?`
      ).run(
        data.name ?? null,
        condVal, condVal,
        actVal, actVal,
        data.isActive !== undefined ? (data.isActive ? 1 : 0) : null,
        data.id, OFFLINE_USER_ID
      )
    }
    return NextResponse.json({ success: true })
  }

  if (action === "delete") {
    const deleteQueries: Record<string, string> = {
      transactions: "DELETE FROM transactions WHERE id=? AND user_id=?",
      accounts: "DELETE FROM accounts WHERE id=? AND user_id=?",
      goals: "DELETE FROM goals WHERE id=? AND user_id=?",
      categories: "DELETE FROM categories WHERE id=? AND user_id=?",
      debts: "DELETE FROM debts WHERE id=? AND user_id=?",
      challenges: "DELETE FROM challenges WHERE id=? AND user_id=?",
      rules: "DELETE FROM rules WHERE id=? AND user_id=?",
    }
    const query = deleteQueries[table]
    if (!query) {
      return NextResponse.json({ error: "Invalid table" }, { status: 400 })
    }
    db.transaction(() => {
      if (table === "transactions") {
        const tx = db.prepare("SELECT account_id, to_account_id, amount, type FROM transactions WHERE id=? AND user_id=?").get(data.id, OFFLINE_USER_ID) as { account_id: string | null; to_account_id: string | null; amount: number; type: string } | undefined
        if (tx) {
          const amt = round2(tx.amount)
          if (tx.account_id && amt !== 0) {
            if (tx.type === "income") {
              db.prepare("UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id=? AND user_id=?").run(amt, tx.account_id, OFFLINE_USER_ID)
            } else if (["expense", "savings", "investment", "transfer"].includes(tx.type)) {
              db.prepare("UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id=? AND user_id=?").run(amt, tx.account_id, OFFLINE_USER_ID)
            }
          }
          if (tx.to_account_id && amt !== 0) {
            db.prepare("UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id=? AND user_id=?").run(amt, tx.to_account_id, OFFLINE_USER_ID)
          }
        }
      }
      db.prepare(query).run(data.id, OFFLINE_USER_ID)
    })()
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 })
}
