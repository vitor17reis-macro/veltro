import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import { getDb } from '@/lib/db'

function getDbPath() {
  const homeDir = process.env.HOME || os.homedir()
  return process.env.CASHBOARD_DB_PATH || path.join(homeDir, '.cashboard', 'cashboard.db')
}

function getBackupDir() {
  const homeDir = process.env.HOME || os.homedir()
  return process.env.CASHBOARD_BACKUP_DIR || path.join(homeDir, 'Documents', 'CashBoard', 'backups')
}

function getBackupKey(dbPath: string): Buffer {
  const envKey = process.env.CASHBOARD_BACKUP_KEY
  if (envKey) {
    return crypto.createHash('sha256').update(envKey).digest()
  }
  const keyPath = path.join(path.dirname(dbPath), '.backup.key')
  if (fs.existsSync(keyPath)) {
    const hex = fs.readFileSync(keyPath, 'utf8').trim()
    if (hex.length === 64) return Buffer.from(hex, 'hex')
  }
  const key = crypto.randomBytes(32)
  fs.mkdirSync(path.dirname(keyPath), { recursive: true, mode: 0o700 })
  fs.writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 })
  return key
}

function encryptBackupFile(plainPath: string, encPath: string, key: Buffer) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const plainData = fs.readFileSync(plainPath)
  const encrypted = Buffer.concat([cipher.update(plainData), cipher.final()])
  const authTag = cipher.getAuthTag()
  fs.writeFileSync(encPath, Buffer.concat([iv, authTag, encrypted]), { mode: 0o600 })
  fs.unlinkSync(plainPath)
}

function listBackupsByMtime(backupDir: string) {
  return fs.readdirSync(backupDir)
    .filter(f => f.endsWith('.db') || f.endsWith('.db.enc'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
    .sort((a, b) => a.mtime - b.mtime)
}

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  try {
    const dbPath = getDbPath()
    const backupDir = getBackupDir()
    if (!fs.existsSync(dbPath)) return NextResponse.json({ error: 'DB not found' }, { status: 404 })
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 })
    const now = new Date()
    const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const tempBackupPath = path.join(backupDir, `cashboard-${timestamp}.db.tmp`)
    const encBackupPath = path.join(backupDir, `cashboard-${timestamp}.db.enc`)
    const db = getDb()
    db.pragma('wal_checkpoint(PASSIVE)')
    await db.backup(tempBackupPath)
    const key = getBackupKey(dbPath)
    encryptBackupFile(tempBackupPath, encBackupPath, key)
    // Ler as stats do backup ANTES de qualquer limpeza, para nunca depender
    // da ordem de remoção para conseguir ler o próprio ficheiro criado agora.
    const stats = fs.statSync(encBackupPath)
    // Ordenar por data de modificação real (mtime), não pelo nome do ficheiro —
    // nomes antigos ("cashboard-20260904.db") e novos ("cashboard-2026-09-05T...")
    // não são comparáveis alfabeticamente de forma cronológica.
    const backups = listBackupsByMtime(backupDir)
    if (backups.length > 10) {
      backups.slice(0, backups.length - 10).forEach(b => fs.unlinkSync(path.join(backupDir, b.name)))
    }
    return NextResponse.json({ success: true, encrypted: true, filename: path.basename(encBackupPath), size: stats.size, timestamp: now.toISOString(), totalBackups: Math.min(backups.length, 10) })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function GET() {
  try {
    const backupDir = getBackupDir()
    if (!fs.existsSync(backupDir)) return NextResponse.json({ backups: [] })
    const backups = listBackupsByMtime(backupDir).reverse().slice(0, 10)
      .map(b => { const stats = fs.statSync(path.join(backupDir, b.name)); return { filename: b.name, encrypted: b.name.endsWith('.db.enc'), size: stats.size, date: new Date(stats.mtime).toISOString() } })
    return NextResponse.json({ backups })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
