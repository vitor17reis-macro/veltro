import React, { useState, useRef } from "react";
import { withAlpha } from "../theme";
import { EmptyState, VeltroModal } from "../components/ui";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { fData } from "../engine";
import DarkDropdown from "../components/DarkDropdown";
import VeltroDatePicker from "../components/VeltroDatePicker";

const CATEGORIAS = ["Crypto", "ETF", "Acoes", "Outro"];
const MOEDAS = ["EUR", "USD", "GBP"];

const GEOGRAFIAS = ["Global", "EUA", "Europa", "Portugal", "Emergentes", "Cripto / Descentralizado", "Outro"];
const SETORES = ["Índice Amplo", "Tecnologia", "Finanças", "Saúde", "Energia", "Ativo Digital", "Obrigações", "Outro"];

const EMPTY_FORM = {
  nome: "", ticker: "", categoria: "Crypto", moeda: "EUR",
  quantidade: "", precoMedio: "", precoActual: "",
  dataAquisicao: "",
  precoAlvoCima: "", precoAlvoBaixo: "",
  isin: "", geografia: "", setor: "", alvoPct: "", tese: "",
};

function Campo({ label, value, onChange, type = "text", placeholder = "", options = null, hint = "" }) {
  const { T } = useApp();
  const inputStyle = {
    width: "100%", background: T.bgInput, border: `1px solid ${T.border}`,
    borderRadius: T.radiusSm || 8, padding: "10px 14px", fontSize: 13, color: T.text,
    outline: "none", boxSizing: "border-box", fontFamily: "inherit",
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>{label}</label>
      {options ? (
        <DarkDropdown
          value={value}
          onChange={onChange}
          options={options.map(o => ({ value: o, label: o }))}
          style={{ width: "100%" }}
          buttonStyle={{ padding: "10px 14px", fontSize: 13, background: T.bgInput, border: `1px solid ${T.border}` }}
        />
      ) : type === "date" ? (
        <VeltroDatePicker
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{ width: "100%" }}
        />
      ) : (
        <input type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} style={inputStyle}
          onFocus={e => e.target.style.borderColor = T.borderHover || T.accent} onBlur={e => e.target.style.borderColor = T.border} />
      )}
      {hint && <div style={{ fontSize: 10, color: T.textMuted }}>{hint}</div>}
    </div>
  );
}

export function ModalConfirmar({ ativo, onConfirm, onClose }) {
  const { T } = useApp();
  return (
    <VeltroModal open onClose={onClose} title="Remover Ativo" maxWidth={420}>
      <div style={{ fontSize: 13, color: T.textSub, marginBottom: 24, lineHeight: 1.6 }}>
        Tem a certeza que quer remover <span style={{ color: T.text, fontWeight: 700 }}>{ativo.nome}</span>? Esta ação não pode ser desfeita.
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button type="button" onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}>Cancelar</button>
        <button type="button" onClick={onConfirm} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: `${withAlpha(T.rose, 9)}`, color: T.rose, border: `1px solid ${withAlpha(T.rose, 27)}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}>Remover</button>
      </div>
    </VeltroModal>
  );
}

export function ModalForm({ ativo, prefil, onSave, onClose }) {
  const { T } = useApp();
  const isEdit = !!ativo?.id;
  const temTransacoes = isEdit && Array.isArray(ativo.transacoes) && ativo.transacoes.length > 0;
  const [form, setForm] = useState(isEdit ? {
    nome: ativo.nome, ticker: ativo.ticker, categoria: ativo.categoria,
    moeda: ativo.moeda || "EUR", quantidade: String(ativo.quantidade),
    precoMedio: String(ativo.precoMedio), precoActual: String(ativo.precoActual || ""),
    precoAlvoCima: String(ativo.precoAlvoCima || ""), precoAlvoBaixo: String(ativo.precoAlvoBaixo || ""),
    isin: ativo.isin || "", geografia: ativo.geografia || "", setor: ativo.setor || "",
    alvoPct: ativo.alvoPct != null ? String(ativo.alvoPct) : "", tese: ativo.tese || "",
  } : { ...EMPTY_FORM, ...(prefil || {}), precoActual: prefil?.precoActual ? String(prefil.precoActual) : "" });
  const [showMeta, setShowMeta] = useState(Boolean(ativo?.isin || ativo?.tese || ativo?.alvoPct != null));
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }));



  const handleSave = async () => {
    if (!form.nome.trim()) { setErro("Nome é obrigatório"); return; }
    if (!form.ticker.trim()) { setErro("Ticker é obrigatório"); return; }
    if (!temTransacoes) {
      if (!form.quantidade || isNaN(Number(form.quantidade)) || Number(form.quantidade) <= 0) { setErro("Quantidade inválida"); return; }
      if (!form.precoMedio || isNaN(Number(form.precoMedio)) || Number(form.precoMedio) <= 0) { setErro("Preço médio inválido"); return; }
    }
    if (form.precoAlvoCima && (isNaN(Number(form.precoAlvoCima)) || Number(form.precoAlvoCima) <= 0)) { setErro("Alvo superior inválido"); return; }
    if (form.precoAlvoBaixo && (isNaN(Number(form.precoAlvoBaixo)) || Number(form.precoAlvoBaixo) <= 0)) { setErro("Alvo inferior inválido"); return; }
    setSaving(true);
    const dataTx = form.dataAquisicao || new Date().toISOString().slice(0, 10);
    const transacoesIniciais = ativo?.transacoes && ativo.transacoes.length > 0
      ? ativo.transacoes
      : [{
          id: `tx_${Date.now()}`,
          tipo: "compra",
          quantidade: Number(form.quantidade),
          preco: Number(form.precoMedio),
          data: dataTx,
          nota: "Posição inicial",
        }];

    await onSave({
      id: ativo?.id || `${form.ticker.toUpperCase()}_${Date.now()}`,
      nome: form.nome.trim(), ticker: form.ticker.trim().toUpperCase(),
      categoria: form.categoria, moeda: form.moeda,
      quantidade: Number(form.quantidade), precoMedio: Number(form.precoMedio),
      precoActual: form.precoActual ? Number(form.precoActual) : Number(form.precoMedio),
      precoAnterior: ativo?.precoAnterior || Number(form.precoMedio),
      change24: ativo?.change24 || 0,
      precoAlvoCima: form.precoAlvoCima ? Number(form.precoAlvoCima) : null,
      precoAlvoBaixo: form.precoAlvoBaixo ? Number(form.precoAlvoBaixo) : null,
      isin: form.isin?.trim().toUpperCase() || "",
      geografia: form.geografia || undefined,
      setor: form.setor || undefined,
      alvoPct: form.alvoPct !== "" && !isNaN(Number(form.alvoPct)) ? Number(form.alvoPct) : null,
      tese: form.tese?.trim() || "",
      transacoes: transacoesIniciais,
    });
    setSaving(false);
  };

  return (
    <VeltroModal open onClose={onClose} disabled={saving} eyebrow={isEdit ? "Editar Ativo" : "Novo Ativo"} title={isEdit ? ativo.nome : "Adicionar Posição"} maxWidth={560}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Campo label="Nome" value={form.nome} onChange={set("nome")} placeholder="ex: Bitcoin" />
            <Campo label="Ticker" value={form.ticker} onChange={set("ticker")} placeholder="ex: BTC-EUR" hint="Ticker do Yahoo Finance" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Campo label="Categoria" value={form.categoria} onChange={set("categoria")} options={CATEGORIAS} />
            <Campo label="Moeda" value={form.moeda} onChange={set("moeda")} options={MOEDAS} />
          </div>
          {temTransacoes ? (
            <div style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 20px" }}>
              <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Quantidade e Preço Médio (calculados a partir das transações)</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Quantidade</div>
                  <div className="font-syne" style={{ fontSize: 14, fontWeight: 700, color: T.textSub }}>{form.quantidade}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Preço Médio</div>
                  <div className="font-syne" style={{ fontSize: 14, fontWeight: 700, color: T.textSub }}>€{Number(form.precoMedio).toLocaleString("pt-PT", { maximumFractionDigits: 4 })}</div>
                </div>
              </div>
              <div style={{ fontSize: 10, color: T.textMuted, marginTop: 8, fontStyle: "italic" }}>Para alterar, gira as transações em "Transações" no detalhe do ativo.</div>
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <Campo label="Quantidade" value={form.quantidade} onChange={set("quantidade")} type="number" placeholder="0.00" />
                <Campo label="Preço Médio (€)" value={form.precoMedio} onChange={set("precoMedio")} type="number" placeholder="0.00" />
              </div>
              <Campo
                label="Data de Aquisição Inicial (opcional)"
                value={form.dataAquisicao}
                onChange={set("dataAquisicao")}
                type="date"
                hint="Se foi há ≥ 365 dias, fica automaticamente isento de IRS (0%)"
              />
            </>
          )}
          <Campo label="Preço Atual (€) — opcional" value={form.precoActual} onChange={set("precoActual")} type="number" placeholder="Deixar vazio para atualizar automaticamente" hint="Se vazio, igual ao preço médio até à próxima atualização" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Campo label="Alerta acima de (€)" value={form.precoAlvoCima} onChange={set("precoAlvoCima")} type="number" placeholder="Opcional" hint="Take-profit" />
            <Campo label="Alerta abaixo de (€)" value={form.precoAlvoBaixo} onChange={set("precoAlvoBaixo")} type="number" placeholder="Opcional" hint="Stop-loss" />
          </div>
          <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 12 }}>
            <button
              type="button"
              onClick={() => setShowMeta(v => !v)}
              style={{
                width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "transparent", border: "none", padding: "4px 0", cursor: "pointer",
                fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.cyan,
              }}
            >
              <span>Metadados &amp; Tese de Investimento (Opcional)</span>
              <span>{showMeta ? "▲ Ocultar" : "▼ Expandir"}</span>
            </button>
            {showMeta && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <Campo label="ISIN" value={form.isin} onChange={set("isin")} placeholder="ex: IE00B5BMR087" />
                  <Campo label="Alvo na Carteira (%)" value={form.alvoPct} onChange={set("alvoPct")} type="number" placeholder="ex: 25" hint="Peso alvo opcional" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <Campo label="Geografia" value={form.geografia || "Global"} onChange={set("geografia")} options={GEOGRAFIAS} />
                  <Campo label="Setor" value={form.setor || "Índice Amplo"} onChange={set("setor")} options={SETORES} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>Tese / Notas do Investidor</label>
                  <textarea
                    value={form.tese}
                    onChange={e => set("tese")(e.target.value)}
                    rows={2}
                    placeholder="Porque deténs este ativo? Ex: Core S&P 500 de acumulação a longo prazo..."
                    style={{
                      width: "100%", background: T.bgInput, border: `1px solid ${T.border}`,
                      borderRadius: T.radiusSm || 8, padding: "10px 14px", fontSize: 12, color: T.text,
                      outline: "none", boxSizing: "border-box", fontFamily: "inherit", resize: "vertical",
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
        {form.quantidade && form.precoMedio && (
          <div style={{ marginTop: 20, background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 20px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Preview</div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>Valor investido</span>
              <span className="font-syne money-blur" style={{ fontSize: 13, fontWeight: 700, color: T.text }}>€{(Number(form.quantidade) * Number(form.precoMedio)).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        )}
        {erro && <div role="alert" style={{ marginTop: 16, padding: "10px 16px", background: `${withAlpha(T.rose, 8)}`, border: `1px solid ${withAlpha(T.rose, 25)}`, borderRadius: T.radiusSm || 8, fontSize: 11, color: T.rose }}>{erro}</div>}
        <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}>Cancelar</button>
          <button type="button" onClick={handleSave} disabled={saving} style={{ flex: 2, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: saving ? T.bgElevated : T.text, color: saving ? T.textMuted : T.bg, border: "none", borderRadius: T.radiusSm || 10, cursor: saving ? "default" : "pointer" }}>
            {saving ? "A guardar..." : isEdit ? "Guardar Alterações" : "Adicionar Ativo"}
          </button>
        </div>
    </VeltroModal>
  );
}


const EMPTY_TX = { tipo: "compra", quantidade: "", preco: "", custos: "", data: new Date().toISOString().slice(0, 10), nota: "", destinoId: "", precoDestino: "" };

export function ModalTransacoes({ ativo, outrosAtivos = [], onSave, onClose, initialValorEur = null }) {
  const { T } = useApp();
  const [transacoes, setTransacoes] = useState(ativo.transacoes || []);
  const [swaps, setSwaps] = useState([]);
  const [novaTx, setNovaTx] = useState(() => {
    const p = Number(ativo.precoActual) || 0;
    const v = Number(initialValorEur) || 0;
    return {
      ...EMPTY_TX,
      preco: ativo.precoActual ? String(ativo.precoActual) : "",
      quantidade: v > 0 && p > 0 ? String(+(v / p).toFixed(8)) : "",
    };
  });
  const [valorEur, setValorEur] = useState(() => (Number(initialValorEur) > 0 ? Number(initialValorEur).toFixed(2) : ""));
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ quantidade: "", preco: "", valorEur: "", data: "", nota: "" });
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);
  const quantidadeRef = useRef(null);
  const { showToast } = useToast();



  const ordenadas = [...transacoes].sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  const isTroca = novaTx.tipo === "troca";
  const isAjuste = novaTx.tipo === "ajuste";
  const destino = outrosAtivos.find(a => String(a.id) === String(novaTx.destinoId));

  const qtdDestinoPreview = (() => {
    const q = Number(novaTx.quantidade), p = Number(novaTx.preco), pd = Number(novaTx.precoDestino);
    if (!q || !p || !pd) return null;
    return (q * p) / pd;
  })();

  const handleAdd = () => {
    if (isAjuste) {
      const delta = Number(novaTx.quantidade);
      if (!novaTx.quantidade || isNaN(delta) || delta === 0) { setErro("Introduz um delta de quantidade (positivo ou negativo, diferente de zero)"); return; }
      if (!novaTx.data) { setErro("Data é obrigatória"); return; }
      setErro("");
      const id = `${ativo.id}_${Date.now()}`;
      setTransacoes(t => [...t, { id, tipo: "ajuste", quantidade: delta, preco: 0, data: novaTx.data, nota: novaTx.nota.trim() || "Correção de quantidade" }]);
      setNovaTx(EMPTY_TX);
      return;
    }
    if (!novaTx.quantidade || isNaN(Number(novaTx.quantidade)) || Number(novaTx.quantidade) <= 0) { setErro("Quantidade inválida"); return; }
    if (!novaTx.preco || isNaN(Number(novaTx.preco)) || Number(novaTx.preco) <= 0) { setErro("Preço inválido"); return; }
    if (!novaTx.data) { setErro("Data é obrigatória"); return; }
    if (isTroca) {
      if (!novaTx.destinoId) { setErro("Escolhe o ativo de destino"); return; }
      if (!novaTx.precoDestino || isNaN(Number(novaTx.precoDestino)) || Number(novaTx.precoDestino) <= 0) { setErro("Preço do ativo destino inválido"); return; }
    }
    setErro("");
    const id = `${ativo.id}_${Date.now()}`;
    const quantidade = Number(novaTx.quantidade), preco = Number(novaTx.preco);
    const custos = Math.max(0, Number(novaTx.custos) || 0);

    if (isTroca) {
      const valor = quantidade * preco;
      const qtdDestino = valor / Number(novaTx.precoDestino);
      const isOrigemCrypto = String(ativo.classe || ativo.categoria || "").toLowerCase() === "crypto" || String(ativo.categoria || "").toLowerCase() === "stablecoin";
      const isDestinoCrypto = String(destino?.classe || destino?.categoria || "").toLowerCase() === "crypto" || String(destino?.categoria || "").toLowerCase() === "stablecoin";
      const isCryptoToCrypto = isOrigemCrypto && isDestinoCrypto;

      if (isCryptoToCrypto) {
        // Art. 10.º, n.º 20 CIRS: diferimento fiscal apenas em permuta Cripto-para-Cripto com custo FIFO transportado
        const sortedTxs = [...transacoes].sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
        const fifoQueue = [];
        for (const tx of sortedTxs) {
          const tp = String(tx.tipo || "").toLowerCase();
          const tq = Number(tx.quantidade) || 0;
          const tpr = Number(tx.preco) || 0;
          const tc = Math.max(0, Number(tx.custos) || 0);
          if (tp === "compra") fifoQueue.push({ qInit: tq, qRem: tq, preco: tpr, custos: tc });
          else if (tp === "venda") {
            let rem = tq;
            while (rem > 1e-10 && fifoQueue.length > 0) {
              if (fifoQueue[0].qRem <= rem + 1e-10) { rem -= fifoQueue[0].qRem; fifoQueue.shift(); }
              else { fifoQueue[0].qRem -= rem; rem = 0; }
            }
          }
        }
        let remToTransport = quantidade;
        let custoTotalTransportado = 0;
        for (const lot of fifoQueue) {
          if (remToTransport <= 1e-10) break;
          const take = Math.min(lot.qRem, remToTransport);
          const feeShare = lot.qInit > 0 ? lot.custos * (take / lot.qInit) : 0;
          custoTotalTransportado += take * lot.preco + feeShare;
          remToTransport -= take;
        }
        if (remToTransport > 1e-10) custoTotalTransportado += remToTransport * (Number(ativo.precoMedio) || 0);
        const custoTransportado = qtdDestino > 0 ? custoTotalTransportado / qtdDestino : 0;
        setTransacoes(t => [...t, { id, tipo: "venda", quantidade, preco, custos, data: novaTx.data, nota: `Troca por ${destino?.nome || ""}` }]);
        setSwaps(s => [...s, {
          destinoId: novaTx.destinoId,
          transacao: { id: `${id}_dest`, tipo: "compra", quantidade: qtdDestino, preco: custoTransportado, custos: 0, data: novaTx.data, nota: `Troca de ${ativo.nome} (custo FIFO transportado)` },
        }]);
      } else {
        // Troca envolvendo ETFs/Ações: alienação tributável normal (sem diferimento fiscal)
        setTransacoes(t => [...t, { id, tipo: "venda", quantidade, preco, custos, data: novaTx.data, nota: `Alienação para ${destino?.nome || ""}` }]);
        setSwaps(s => [...s, {
          destinoId: novaTx.destinoId,
          transacao: { id: `${id}_dest`, tipo: "compra", quantidade: qtdDestino, preco: Number(novaTx.precoDestino), custos: 0, data: novaTx.data, nota: `Aquisição com produto de ${ativo.nome}` },
        }]);
      }
    } else {
      setTransacoes(t => [...t, { id, tipo: novaTx.tipo, quantidade, preco, custos, data: novaTx.data, nota: novaTx.nota.trim() }]);
    }
    setNovaTx(EMPTY_TX);
  };

  const handleRemove = (id) => {
    setTransacoes(t => t.filter(tx => tx.id !== id));
    setSwaps(s => s.filter(sw => sw.transacao.id !== `${id}_dest`));
  };

  const handleGuardar = async () => {
    setSaving(true);
    try {
      await onSave(transacoes, swaps);
      showToast("✓ Transações guardadas", "success");
    } catch (e) {
      showToast("Erro ao guardar transações", "error");
    }
    setSaving(false);
  };

  const inputStyle = {
    width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 8,
    padding: "10px 12px", fontSize: 12, color: T.text, outline: "none", boxSizing: "border-box",
    fontFamily: "inherit", height: 38,
  };
  const labelStyle = { fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6, fontWeight: 700 };

  return (
    <VeltroModal open onClose={onClose} disabled={saving} eyebrow="Transações" title={ativo.nome} maxWidth={620}>

        <div style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: "18px", marginBottom: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <label style={labelStyle}>Tipo</label>
            <DarkDropdown
              value={novaTx.tipo}
              onChange={val => setNovaTx(f => ({ ...EMPTY_TX, tipo: val, preco: ativo.precoActual ? String(ativo.precoActual) : "" }))}
              options={[
                { value: "compra", label: "Compra" },
                { value: "venda", label: "Venda" },
                { value: "troca", label: "Troca por outro ativo" },
                { value: "ajuste", label: "Ajuste de quantidade (arredondamentos)" },
              ]}
              style={{ width: "100%" }}
              buttonStyle={{ padding: "10px 14px", fontSize: 13, background: T.bgInput, border: `1px solid ${T.border}` }}
            />
          </div>

          {isAjuste ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={labelStyle}>Delta de Quantidade (+/-)</label>
                <input ref={quantidadeRef} type="number" value={novaTx.quantidade} onChange={e => setNovaTx(f => ({ ...f, quantidade: e.target.value }))} placeholder="ex: 0.0032 ou -0.0032" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Data</label>
                <VeltroDatePicker value={novaTx.data} onChange={e => setNovaTx(f => ({ ...f, data: e.target.value }))} style={{ width: "100%" }} />
              </div>
              <div style={{ gridColumn: "1 / -1", fontSize: 10, color: T.textSub }}>
                Corrige a quantidade sem mexer no custo total investido — o preço médio ajusta-se automaticamente. Usa um valor positivo para adicionar (ex: encontraste mais do que tinhas registado) ou negativo para remover (ex: dust/fees em espécie).
              </div>
            </div>
          ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
            <div>
              <label style={labelStyle}>Valor (€)</label>
              <input
                type="text"
                inputMode="decimal"
                value={valorEur}
                onChange={e => {
                  const val = e.target.value;
                  setValorEur(val);
                  const vNum = parseFloat(val.replace(",", "."));
                  const pNum = parseFloat(String(novaTx.preco).replace(",", "."));
                  if (vNum > 0 && pNum > 0) {
                    setNovaTx(f => ({ ...f, quantidade: String(+(vNum / pNum).toFixed(8)) }));
                  } else if (!val) {
                    setNovaTx(f => ({ ...f, quantidade: "" }));
                  }
                }}
                placeholder="0.00"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Quantidade</label>
              <input
                ref={quantidadeRef}
                type="number"
                value={novaTx.quantidade}
                onChange={e => {
                  const val = e.target.value;
                  setNovaTx(f => ({ ...f, quantidade: val }));
                  const qNum = parseFloat(val.replace(",", "."));
                  const pNum = parseFloat(String(novaTx.preco).replace(",", "."));
                  if (qNum > 0 && pNum > 0) {
                    setValorEur((qNum * pNum).toFixed(2));
                  } else if (!val) {
                    setValorEur("");
                  }
                }}
                placeholder="0.00"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>{isTroca ? `Preço ${ativo.ticker} (€)` : "Preço (€)"}</label>
              <input
                type="number"
                value={novaTx.preco}
                onChange={e => {
                  const val = e.target.value;
                  setNovaTx(f => ({ ...f, preco: val }));
                  const pNum = parseFloat(val.replace(",", "."));
                  const vNum = parseFloat(String(valorEur).replace(",", "."));
                  if (vNum > 0 && pNum > 0) {
                    setNovaTx(f => ({ ...f, preco: val, quantidade: String(+(vNum / pNum).toFixed(8)) }));
                  }
                }}
                placeholder="0.00"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Comissão (€)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={novaTx.custos}
                onChange={e => setNovaTx(f => ({ ...f, custos: e.target.value }))}
                placeholder="0.00"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Data</label>
              <VeltroDatePicker value={novaTx.data} onChange={e => setNovaTx(f => ({ ...f, data: e.target.value }))} style={{ width: "100%" }} />
            </div>
          </div>
          )}

          {isTroca && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingTop: 4, borderTop: `1px solid ${T.border}`, marginTop: 4 }}>
              <div>
                <label style={labelStyle}>Trocar por</label>
                <DarkDropdown
                  value={novaTx.destinoId}
                  onChange={destId => {
                    const destAtivo = outrosAtivos.find(a => String(a.id) === String(destId));
                    setNovaTx(f => ({ ...f, destinoId: destId, precoDestino: destAtivo?.precoActual ? String(destAtivo.precoActual) : f.precoDestino }));
                  }}
                  options={[
                    { value: "", label: "Escolher ativo..." },
                    ...outrosAtivos.map(a => ({ value: a.id, label: `${a.nome} (${a.ticker})` })),
                  ]}
                  style={{ width: "100%" }}
                  buttonStyle={{ padding: "10px 14px", fontSize: 13, background: T.bgInput, border: `1px solid ${T.border}` }}
                />
              </div>
              <div>
                <label style={labelStyle}>Preço {destino?.ticker || "destino"} (€)</label>
                <input type="number" value={novaTx.precoDestino} onChange={e => setNovaTx(f => ({ ...f, precoDestino: e.target.value }))} placeholder="0.00" style={inputStyle} />
              </div>
              {qtdDestinoPreview != null && (
                <div style={{ gridColumn: "1 / -1", fontSize: 10, color: T.cyan }}>
                  ≈ Vais receber {qtdDestinoPreview.toLocaleString("pt-PT", { maximumFractionDigits: 6 })} {destino?.ticker}
                </div>
              )}
            </div>
          )}

          {!isTroca && (
            <div>
              <label style={labelStyle}>Nota (opcional)</label>
              <input type="text" value={novaTx.nota} onChange={e => setNovaTx(f => ({ ...f, nota: e.target.value }))} placeholder="ex: DCA mensal" style={inputStyle} />
            </div>
          )}

          <button type="button" onClick={handleAdd} style={{ padding: "11px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: T.text, color: T.bg, border: "none", borderRadius: T.radiusSm || 8, cursor: "pointer" }}>+ Adicionar Transação</button>
        </div>
        {erro && <div role="alert" style={{ marginBottom: 16, padding: "10px 16px", background: `${withAlpha(T.rose, 8)}`, border: `1px solid ${withAlpha(T.rose, 25)}`, borderRadius: T.radiusSm || 8, fontSize: 11, color: T.rose }}>{erro}</div>}

        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 24 }}>
          {ordenadas.length === 0 && (
            <EmptyState
              icon="○"
              title="Sem transações registadas"
              text="Regista a primeira compra, venda ou troca deste ativo."
              action={{ label: "+ Adicionar transação", onClick: () => quantidadeRef.current?.focus() }}
            />
          )}
          {ordenadas.map(tx => {
            const cor = tx.tipo === "compra" ? T.green : T.rose;
            const totalEur = Number(tx.quantidade) * Number(tx.preco);
            const isEditing = editingId === tx.id;
            if (isEditing) {
              return (
                <div key={tx.id} style={{ padding: "12px 14px", background: T.bgElevated, border: `1px solid ${T.borderHover || T.border}`, borderRadius: T.radiusSm || 8, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: cor, background: `${withAlpha(cor, 8)}`, border: `1px solid ${withAlpha(cor, 19)}`, borderRadius: 3, padding: "2px 6px", textTransform: "uppercase" }}>{tx.tipo}</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => {
                          const qNum = parseFloat(String(editDraft.quantidade).replace(",", "."));
                          const pNum = parseFloat(String(editDraft.preco).replace(",", "."));
                          if (!qNum || isNaN(qNum) || pNum < 0 || isNaN(pNum)) {
                            setErro("Quantidade e preço inválidos");
                            return;
                          }
                          setErro("");
                          setTransacoes(prev => prev.map(t => t.id === tx.id ? { ...t, quantidade: qNum, preco: pNum, data: editDraft.data || t.data, nota: editDraft.nota } : t));
                          setEditingId(null);
                        }}
                        style={{ padding: "4px 10px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: T.text, color: T.bg, border: "none", borderRadius: 5, cursor: "pointer" }}
                      >
                        Aplicar
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        style={{ padding: "4px 8px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 5, cursor: "pointer" }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
                    <div>
                      <label style={labelStyle}>Valor (€)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editDraft.valorEur}
                        onChange={e => {
                          const val = e.target.value;
                          const vNum = parseFloat(val.replace(",", "."));
                          const pNum = parseFloat(String(editDraft.preco).replace(",", "."));
                          setEditDraft(d => ({
                            ...d,
                            valorEur: val,
                            quantidade: vNum > 0 && pNum > 0 ? String(+(vNum / pNum).toFixed(8)) : (!val ? "" : d.quantidade),
                          }));
                        }}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Quantidade</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editDraft.quantidade}
                        onChange={e => {
                          const val = e.target.value;
                          const qNum = parseFloat(val.replace(",", "."));
                          const pNum = parseFloat(String(editDraft.preco).replace(",", "."));
                          setEditDraft(d => ({
                            ...d,
                            quantidade: val,
                            valorEur: qNum > 0 && pNum > 0 ? (qNum * pNum).toFixed(2) : (!val ? "" : d.valorEur),
                          }));
                        }}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Preço (€)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editDraft.preco}
                        onChange={e => {
                          const val = e.target.value;
                          const pNum = parseFloat(val.replace(",", "."));
                          const vNum = parseFloat(String(editDraft.valorEur).replace(",", "."));
                          setEditDraft(d => ({
                            ...d,
                            preco: val,
                            quantidade: vNum > 0 && pNum > 0 ? String(+(vNum / pNum).toFixed(8)) : d.quantidade,
                          }));
                        }}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Data</label>
                      <VeltroDatePicker value={editDraft.data} onChange={e => setEditDraft(d => ({ ...d, data: e.target.value }))} style={{ width: "100%" }} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Nota</label>
                    <input type="text" value={editDraft.nota} onChange={e => setEditDraft(d => ({ ...d, nota: e.target.value }))} placeholder="ex: DCA mensal" style={inputStyle} />
                  </div>
                </div>
              );
            }
            return (
              <div key={tx.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minWidth: 0 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: cor, background: `${withAlpha(cor, 8)}`, border: `1px solid ${withAlpha(cor, 19)}`, borderRadius: 3, padding: "2px 6px", textTransform: "uppercase", flexShrink: 0 }}>{tx.tipo}</span>
                  <span style={{ fontSize: 11, color: T.textSub, flexShrink: 0 }}>{fData(tx.data)}</span>
                  <span className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: T.text, flexShrink: 0 }}>{tx.quantidade} × €{Number(tx.preco).toLocaleString("pt-PT", { maximumFractionDigits: 4 })}</span>
                  <span className="v-num money-blur" style={{ fontSize: 11, color: T.textSub, flexShrink: 0 }}>(€{totalEur.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span>
                  {tx.nota && <span style={{ fontSize: 10, color: T.textMuted, fontStyle: "italic" }}>{tx.nota}</span>}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <button
                    onClick={() => {
                      setEditingId(tx.id);
                      setEditDraft({
                        quantidade: String(tx.quantidade ?? ""),
                        preco: String(tx.preco ?? ""),
                        valorEur: totalEur > 0 ? totalEur.toFixed(2) : "",
                        data: tx.data || "",
                        nota: tx.nota || "",
                      });
                    }}
                    title="Editar transação"
                    style={{ background: "transparent", border: "none", color: T.textSub, cursor: "pointer", fontSize: 12 }}
                  >
                    ✎
                  </button>
                  <button onClick={() => handleRemove(tx.id)} style={{ background: "transparent", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 13 }}>✕</button>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}>Cancelar</button>
          <button type="button" onClick={handleGuardar} disabled={saving} style={{ flex: 2, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: saving ? T.bgElevated : T.text, color: saving ? T.textMuted : T.bg, border: "none", borderRadius: T.radiusSm || 10, cursor: saving ? "default" : "pointer" }}>
            {saving ? "A guardar..." : "Guardar Transações"}
          </button>
        </div>
    </VeltroModal>
  );
}
