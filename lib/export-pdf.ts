import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

export interface ExportCategoryBreakdownItem {
  name: string
  amount: number
  pct: number
}

export interface ExportTransactionItem {
  date: string
  description?: string
  categoryName?: string
  type: string
  amount: number
}

export interface ExportReportPdfOptions {
  monthLabel: string
  income: number
  expense: number
  savings: number
  investment: number
  balance: number
  netWorth: number
  transactions: ExportTransactionItem[]
  categoryBreakdown: ExportCategoryBreakdownItem[]
  formatCurrency: (v: number) => string
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number }
}

export function exportReportPDF({
  monthLabel,
  income,
  expense,
  savings,
  investment,
  balance,
  netWorth,
  transactions,
  categoryBreakdown,
  formatCurrency,
}: ExportReportPdfOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" }) as JsPdfWithAutoTable
  const pageWidth = doc.internal.pageSize.getWidth()
  const now = new Date()

  // ── Header ──
  doc.setFillColor(6, 78, 59)
  doc.rect(0, 0, pageWidth, 45, "F")

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(10)
  doc.setFont("helvetica", "normal")
  doc.text("CASHBOARD · RELATÓRIO FINANCEIRO", 15, 12)

  doc.setFontSize(22)
  doc.setFont("helvetica", "bold")
  doc.text(monthLabel.toUpperCase(), 15, 28)

  doc.setFontSize(9)
  doc.setFont("helvetica", "normal")
  doc.text(`Gerado em ${now.toLocaleDateString("pt-PT", { day: "2-digit", month: "long", year: "numeric" })}`, 15, 38)

  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text(`Património: ${formatCurrency(netWorth)}`, pageWidth - 15, 28, { align: "right" })

  // ── KPIs ──
  doc.setTextColor(30, 30, 30)
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.text("RESUMO DO MÊS", 15, 58)

  const kpis = [
    { label: "Receitas", value: formatCurrency(income), color: [16, 185, 129] as [number,number,number] },
    { label: "Despesas", value: formatCurrency(expense), color: [239, 68, 68] as [number,number,number] },
    { label: "Poupança", value: formatCurrency(savings), color: [245, 158, 11] as [number,number,number] },
    { label: "Investido", value: formatCurrency(investment), color: [99, 102, 241] as [number,number,number] },
    { label: "Saldo", value: formatCurrency(balance), color: (balance >= 0 ? [16, 185, 129] : [239, 68, 68]) as [number,number,number] },
  ]

  const boxW = (pageWidth - 30 - 16) / 5
  kpis.forEach((k, i) => {
    const x = 15 + i * (boxW + 4)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(x, 63, boxW, 22, 2, 2, "F")
    doc.setFillColor(...k.color)
    doc.roundedRect(x, 63, 3, 22, 1, 1, "F")
    doc.setTextColor(100, 116, 139)
    doc.setFontSize(7)
    doc.setFont("helvetica", "normal")
    doc.text(k.label.toUpperCase(), x + 6, 71)
    doc.setTextColor(30, 30, 30)
    doc.setFontSize(9)
    doc.setFont("helvetica", "bold")
    doc.text(k.value, x + 6, 80)
  })

  // ── Category breakdown ──
  if (categoryBreakdown && categoryBreakdown.length > 0) {
    doc.setFontSize(11)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(30, 30, 30)
    doc.text("DESPESAS POR CATEGORIA", 15, 100)

    autoTable(doc, {
      startY: 104,
      head: [["Categoria", "Valor", "% do Total"]],
      body: categoryBreakdown.map((c) => [
        c.name,
        formatCurrency(c.amount),
        `${c.pct.toFixed(1)}%`,
      ]),
      headStyles: { fillColor: [6, 78, 59], textColor: 255, fontSize: 8, fontStyle: "bold" },
      bodyStyles: { fontSize: 8, textColor: [30, 30, 30] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
      margin: { left: 15, right: 15 },
    })
  }

  // ── Transactions ──
  const finalY = doc.lastAutoTable?.finalY || 140
  doc.setFontSize(11)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(30, 30, 30)
  doc.text("TRANSAÇÕES DO MÊS", 15, finalY + 12)

  if (transactions && transactions.length > 0) {
    autoTable(doc, {
      startY: finalY + 16,
      head: [["Data", "Descrição", "Categoria", "Tipo", "Valor"]],
      body: transactions.map((t) => [
        new Date(t.date).toLocaleDateString("pt-PT"),
        t.description || "—",
        t.categoryName || "—",
        t.type === "expense" ? "Despesa" : t.type === "income" ? "Receita" : t.type === "savings" ? "Poupança" : t.type === "investment" ? "Investimento" : "Transferência",
        (t.type === "expense" ? "-" : "+") + formatCurrency(t.amount),
      ]),
      headStyles: { fillColor: [6, 78, 59], textColor: 255, fontSize: 8, fontStyle: "bold" },
      bodyStyles: { fontSize: 7.5, textColor: [30, 30, 30] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: { 4: { halign: "right" } },
      margin: { left: 15, right: 15 },
    })
  }

  // ── Footer ──
  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setTextColor(150, 150, 150)
    doc.setFont("helvetica", "normal")
    doc.text("CashBoard · Relatório Financeiro Pessoal", 15, 290)
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 15, 290, { align: "right" })
  }

  doc.save(`cashboard-${monthLabel.toLowerCase().replace(/ /g, "-")}.pdf`)
}
