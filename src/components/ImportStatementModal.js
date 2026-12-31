import { useState, useMemo, useRef, useEffect } from "react";
import { withAlpha } from "../theme";
import useModalA11y from "../hooks/useModalA11y";
import DarkDropdown from "./DarkDropdown";
import VeltroCheckbox from "./VeltroCheckbox";
import { Badge } from "./ui";
import { ff2 as ff } from "../engine";
import {
  parseCsvStatement,
  parseOfxStatement,
  dedupeTransactions,
} from "../utils/statementParser";

function matchRuleCategory(description, rules = []) {
  const desc = String(description || "").toLowerCase();
  if (!desc) return "";
  for (const r of rules) {
    if (r.is_active === 0) continue;
    const kw = String(r.condition_value || "").trim().toLowerCase();
    if (kw && desc.includes(kw)) {
      return r.action_value || "";
    }
  }
  return "";
}

export default function ImportStatementModal({
  open,
  onClose,
  T,
  accounts = [],
  categories = [],
  existingTransactions = [],
  rules = [],
  onImported,
  showToast,
}) {
  const [importing, setImporting] = useState(false);
  const { dialogProps } = useModalA11y(open, onClose, { disabled: importing });
  const fileInputRef = useRef(null);

  const [fileName, setFileName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [parsedRaw, setParsedRaw] = useState([]);
  const [rows, setRows] = useState([]);
  const [parseError, setParseError] = useState("");

  useEffect(() => {
    if (open) {
      setAccountId((prev) => prev || accounts[0]?.id || "");
    } else {
      setFileName("");
      setParsedRaw([]);
      setRows([]);
      setParseError("");
      setImporting(false);
    }
  }, [open, accounts]);

  const existingNormalized = useMemo(
    () =>
      (existingTransactions || []).map((t) => {
        const rawAmt = Math.abs(Number(t.amount) || 0);
        const signed = t.type === "income" ? rawAmt : -rawAmt;
        return {
          date: (t.date || "").slice(0, 10),
          description: t.description || "",
          amount: Math.round(signed * 100) / 100,
          account_id: t.account_id || null,
          fitid: t.fitid || undefined,
        };
      }),
    [existingTransactions],
  );

  // Recalcula deduplicação sempre que os movimentos lidos ou a conta de destino mudam
  useEffect(() => {
    if (!parsedRaw.length) {
      setRows([]);
      return;
    }
    const { duplicates } = dedupeTransactions(parsedRaw, existingNormalized, { accountId });
    const dupSet = new Set(duplicates);
    const prepared = parsedRaw.map((tx, idx) => {
      const isDuplicate = dupSet.has(tx);
      const txType = tx.amount < 0 ? "expense" : "income";
      const matchedCat = matchRuleCategory(tx.description, rules);
      return {
        _id: `${idx}-${tx.date}-${tx.amount}`,
        date: tx.date,
        description: tx.description,
        amount: tx.amount,
        type: txType,
        categoryId: matchedCat,
        toAccountId: "",
        fitid: tx.fitid || null,
        isDuplicate,
        selected: !isDuplicate,
        source: tx.source,
      };
    });
    setRows(prepared);
  }, [parsedRaw, existingNormalized, accountId, rules]);

  const decodeStatementBuffer = (buffer) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder("windows-1252").decode(buffer);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError("");
    setFileName(file.name);
    try {
      const text = typeof file.arrayBuffer === "function"
        ? decodeStatementBuffer(await file.arrayBuffer())
        : await file.text();
      const lowerName = file.name.toLowerCase();
      const isOfx =
        lowerName.endsWith(".ofx") ||
        lowerName.endsWith(".qfx") ||
        /<STMTTRN>/i.test(text);
      const parsed = isOfx ? parseOfxStatement(text) : parseCsvStatement(text);

      if (!parsed.length) {
        setParsedRaw([]);
        setRows([]);
        setParseError(
          "Não foi possível extrair movimentos deste ficheiro. Confirma o cabeçalho (Data;Descrição;Valor) ou formato OFX.",
        );
        return;
      }

      setParsedRaw(parsed);
    } catch (err) {
      setParsedRaw([]);
      setRows([]);
      setParseError("Erro ao ler o ficheiro: " + (err?.message || "falha inesperada"));
    }
  };

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const duplicateCount = useMemo(() => rows.filter((r) => r.isDuplicate).length, [rows]);
  const uniqueCount = rows.length - duplicateCount;

  const toggleRow = (id) => {
    setRows((prev) =>
      prev.map((r) => (r._id === id ? { ...r, selected: !r.selected } : r)),
    );
  };

  const setRowCategory = (id, catId) => {
    setRows((prev) =>
      prev.map((r) => (r._id === id ? { ...r, categoryId: catId } : r)),
    );
  };

  const setRowType = (id, nextType) => {
    setRows((prev) =>
      prev.map((r) =>
        r._id === id
          ? {
              ...r,
              type: nextType,
              categoryId: nextType === "transfer" ? "" : r.categoryId,
              toAccountId: nextType === "transfer" || nextType === "savings" ? r.toAccountId : "",
            }
          : r,
      ),
    );
  };

  const setRowToAccount = (id, toAccId) => {
    setRows((prev) =>
      prev.map((r) => (r._id === id ? { ...r, toAccountId: toAccId } : r)),
    );
  };

  const toggleSelectAllNonDuplicates = () => {
    const allNonDupSelected = rows
      .filter((r) => !r.isDuplicate)
      .every((r) => r.selected);
    setRows((prev) =>
      prev.map((r) =>
        r.isDuplicate ? r : { ...r, selected: !allNonDupSelected },
      ),
    );
  };

  const handleImport = async () => {
    if (importing || selectedRows.length === 0) return;
    if (!accountId) {
      showToast?.("Seleciona a conta de destino antes de importar", "warn");
      return;
    }
    setImporting(true);
    try {
      const payload = selectedRows.map((r) => ({
        type: r.type,
        amount: Math.abs(r.amount),
        description: r.description,
        date: r.date,
        category: r.categoryId || null,
        account_id: accountId,
        to_account_id: r.toAccountId || null,
        fitid: r.fitid || null,
        notes: `Importado (${(r.source || "csv").toUpperCase()})`,
      }));

      let okCount = 0;
      let errCount = 0;
      if (typeof window.electronAPI?.cashboardAddTxBatch === "function") {
        const res = await window.electronAPI.cashboardAddTxBatch(payload);
        if (res?.ok) okCount = res.count ?? payload.length;
        else errCount = payload.length;
      } else {
        for (const item of payload) {
          const res = await window.electronAPI?.cashboardAddTx(item);
          if (res?.ok) okCount++;
          else errCount++;
        }
      }

      if (okCount > 0) {
        showToast?.(
          errCount > 0
            ? `✓ ${okCount} movimentos importados (${errCount} falharam)`
            : `✓ ${okCount} movimentos importados com sucesso`,
          errCount > 0 ? "warn" : "success",
        );
        await onImported?.();
        onClose?.();
      } else {
        showToast?.("Nenhum movimento foi importado. Verifica a conta selecionada.", "danger");
      }
    } catch (err) {
      showToast?.("Erro durante a importação: " + (err?.message || ""), "danger");
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose?.();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: T.z?.modal || 3000,
        background: T.backdrop || "var(--v-backdrop)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        {...dialogProps}
        aria-label="Importar Extrato CSV ou OFX"
        style={{
          width: "min(1040px, 96vw)",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          background: T.bgCard,
          border: `1px solid ${T.border}`,
          borderRadius: 16,
          boxShadow: "0 24px 64px rgba(0,0,0,0.45)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: `1px solid ${T.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.text }}>
              📥 Importar Extrato Bancário (CSV / OFX)
            </div>
            <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
              Pré-visualização com deteção automática de duplicados e regras de categorização
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Fechar modal de importação"
            style={{
              background: "transparent",
              border: `1px solid ${T.border}`,
              color: T.textSub,
              borderRadius: 8,
              width: 30,
              height: 30,
              cursor: importing ? "not-allowed" : "pointer",
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>

        {/* Controls */}
        <div
          style={{
            padding: "14px 20px",
            borderBottom: `1px solid ${T.border}`,
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr)",
            gap: 14,
            alignItems: "end",
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: T.textSub, marginBottom: 6 }}>
              Ficheiro de extrato (.csv, .ofx, .qfx)
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.ofx,.qfx,.txt"
                onChange={handleFileChange}
                aria-label="Escolher ficheiro CSV ou OFX"
                style={{
                  fontSize: 11,
                  color: T.text,
                  background: T.bgInput,
                  border: `1px solid ${T.border}`,
                  borderRadius: 8,
                  padding: "6px 10px",
                  width: "100%",
                  cursor: "pointer",
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: T.textSub, marginBottom: 6 }}>
              Conta de destino
            </div>
            <DarkDropdown
              value={accountId}
              onChange={setAccountId}
              options={(accounts || []).map((a) => ({
                value: a.id,
                label: a.name,
              }))}
              placeholder="Selecionar conta..."
            />
          </div>
        </div>

        {/* Summary bar */}
        {rows.length > 0 && (
          <div
            style={{
              padding: "10px 20px",
              background: T.bgInput,
              borderBottom: `1px solid ${T.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 11 }}>
              <span style={{ color: T.textSub }}>
                Ficheiro: <strong style={{ color: T.text }}>{fileName}</strong>
              </span>
              <Badge color={T.cyan}>{rows.length} lidas</Badge>
              <Badge color={T.green}>{uniqueCount} novas</Badge>
              {duplicateCount > 0 && (
                <Badge color={T.amber}>{duplicateCount} duplicados</Badge>
              )}
            </div>
            <button
              type="button"
              onClick={toggleSelectAllNonDuplicates}
              style={{
                background: "transparent",
                border: `1px solid ${T.border}`,
                color: T.textSub,
                borderRadius: 8,
                padding: "4px 10px",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Alternar seleção (novas)
            </button>
          </div>
        )}

        {/* Body / Preview Table */}
        <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px" }}>
          {parseError && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                background: withAlpha(T.rose, 10),
                border: `1px solid ${withAlpha(T.rose, 33)}`,
                color: T.rose,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {parseError}
            </div>
          )}

          {!parseError && rows.length === 0 && (
            <div
              style={{
                padding: "36px 20px",
                textAlign: "center",
                color: T.textSub,
                fontSize: 12,
              }}
            >
              Escolhe um ficheiro <strong>.csv</strong> (ex.: separador <code>;</code> ou <code>,</code>, datas PT <code>DD/MM/AAAA</code>) ou <strong>.ofx</strong> para pré-visualizar os movimentos antes de gravar na base de dados.
            </div>
          )}

          {rows.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {rows.map((r) => {
                const typeCats = (categories || []).filter((c) => !c.type || c.type === r.type);
                const needsToAcc = r.type === "transfer" || r.type === "savings";
                const otherAccounts = (accounts || []).filter((a) => a.id !== accountId);
                return (
                  <div
                    key={r._id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "28px 88px 1fr 98px 128px 170px 84px",
                      gap: 8,
                      alignItems: "center",
                      padding: "8px 10px",
                      borderRadius: 10,
                      background: r.isDuplicate ? withAlpha(T.amber, 5) : T.bgInput,
                      border: `1px solid ${r.selected ? withAlpha(T.cyan, 33) : T.border}`,
                      opacity: r.selected ? 1 : 0.65,
                    }}
                  >
                    <VeltroCheckbox
                      checked={r.selected}
                      onChange={() => toggleRow(r._id)}
                      ariaLabel={`Selecionar ${r.description}`}
                    />
                    <span className="v-num" style={{ fontSize: 11, color: T.textSub }}>
                      {r.date}
                    </span>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: T.text,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={r.description}
                    >
                      {r.description}
                    </div>
                    <span
                      className="v-num money-blur"
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        textAlign: "right",
                        color: r.type === "income" ? T.green : r.type === "transfer" ? T.cyan : T.rose,
                      }}
                    >
                      {r.type === "income" ? "+" : r.type === "transfer" ? "⇄" : "-"}
                      {ff(Math.abs(r.amount))}
                    </span>
                    <DarkDropdown
                      value={r.type}
                      onChange={(val) => setRowType(r._id, val)}
                      options={[
                        { value: "expense", label: "Despesa" },
                        { value: "income", label: "Receita" },
                        { value: "savings", label: "Poupança" },
                        { value: "investment", label: "Investimento" },
                        { value: "transfer", label: "Transferência" },
                      ]}
                      placeholder="Tipo..."
                    />
                    {needsToAcc ? (
                      <DarkDropdown
                        value={r.toAccountId}
                        onChange={(val) => setRowToAccount(r._id, val)}
                        options={[
                          { value: "", label: "Conta destino..." },
                          ...otherAccounts.map((a) => ({ value: a.id, label: a.name })),
                        ]}
                        placeholder="Conta destino..."
                      />
                    ) : (
                      <DarkDropdown
                        value={r.categoryId}
                        onChange={(val) => setRowCategory(r._id, val)}
                        options={[
                          { value: "", label: "Sem categoria" },
                          ...typeCats.map((c) => ({ value: c.id, label: c.name })),
                        ]}
                        placeholder="Categoria..."
                      />
                    )}
                    <div style={{ textAlign: "right" }}>
                      {r.isDuplicate ? (
                        <Badge color={T.amber}>Duplicado</Badge>
                      ) : (
                        <Badge color={r.type === "income" ? T.green : r.type === "transfer" ? T.cyan : T.rose}>
                          {r.type === "income" ? "Receita" : r.type === "transfer" ? "Transf." : r.type === "savings" ? "Poupança" : r.type === "investment" ? "Invest." : "Despesa"}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "14px 20px",
            borderTop: `1px solid ${T.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <span style={{ fontSize: 11, color: T.textSub }}>
            {selectedRows.length} selecionado(s) para importar
          </span>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              style={{
                padding: "9px 14px",
                borderRadius: 10,
                border: `1px solid ${T.border}`,
                background: "transparent",
                color: T.textSub,
                fontSize: 12,
                fontWeight: 700,
                cursor: importing ? "not-allowed" : "pointer",
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={importing || selectedRows.length === 0}
              onClick={handleImport}
              style={{
                padding: "9px 16px",
                borderRadius: 10,
                border: "none",
                background:
                  importing || selectedRows.length === 0 ? T.border : T.cyan,
                color: T.onAccent || "var(--v-on-accent)",
                fontSize: 12,
                fontWeight: 800,
                cursor:
                  importing || selectedRows.length === 0
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {importing
                ? "A importar..."
                : `Importar ${selectedRows.length} movimento(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
