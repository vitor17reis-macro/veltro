import React, { useState, useRef, useEffect } from "react";
import { EmptyState } from "../components/ui";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { fData } from "../engine";
import DarkDropdown from "../components/DarkDropdown";

const CATEGORIAS = ["Crypto", "ETF", "Acoes", "Outro"];
const MOEDAS = ["EUR", "USD", "GBP"];

const EMPTY_FORM = {
  nome: "", ticker: "", categoria: "Crypto", moeda: "EUR",
  quantidade: "", precoMedio: "", precoActual: "",
  dataAquisicao: "",
  precoAlvoCima: "", precoAlvoBaixo: "",
};

function Campo({ label, value, onChange, type = "text", placeholder = "", options = null, hint = "" }) {
  const { T } = useApp();
  const inputStyle = {
    width: "100%", background: T.bgInput, border: `1px solid ${T.border}`,
    borderRadius: 8, padding: "10px 14px", fontSize: 13, color: "#fff",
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
      ) : (
        <input type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} style={inputStyle}
          onFocus={e => e.target.style.borderColor = "#444"} onBlur={e => e.target.style.borderColor = "#2a2a2a"} />
      )}
      {hint && <div style={{ fontSize: 10, color: "#333" }}>{hint}</div>}
    </div>
  );
}

export function ModalConfirmar({ ativo, onConfirm, onClose }) {
  const { T } = useApp();
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, backdropFilter: "blur(6px)" }} onClick={onClose}>
      <div style={{ background: "#0d0d0d", border: "1px solid #ff005330", borderRadius: 20, padding: "36px", width: "min(400px, 90vw)" }} onClick={e => e.stopPropagation()}>
        <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: "#fff", marginBottom: 10 }}>Remover Ativo</div>
        <div style={{ fontSize: 13, color: T.textMuted, marginBottom: 24, lineHeight: 1.6 }}>
          Tem a certeza que quer remover <span style={{ color: "#fff", fontWeight: 700 }}>{ativo.nome}</span>? Esta ação não pode ser desfeita.
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Cancelar</button>
          <button onClick={onConfirm} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "#ff005515", color: "#ff0055", border: "1px solid #ff005330", borderRadius: 10, cursor: "pointer" }}>Remover</button>
        </div>
      </div>
    </div>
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
  } : { ...EMPTY_FORM, ...(prefil || {}), precoActual: prefil?.precoActual ? String(prefil.precoActual) : "" });
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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
      transacoes: transacoesIniciais,
    });
    setSaving(false);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, backdropFilter: "blur(6px)" }} onClick={onClose}>
      <div style={{ background: "#0d0d0d", border: "1px solid #222", borderRadius: 20, padding: "36px", width: "min(560px, 90vw)", maxHeight: "90vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 6 }}>{isEdit ? "Editar Ativo" : "Novo Ativo"}</div>
            <div className="font-syne" style={{ fontSize: 22, fontWeight: 800, color: "#fff" }}>{isEdit ? ativo.nome : "Adicionar Posição"}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "1px solid #222", color: T.textMuted, borderRadius: 8, width: 36, height: 36, cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
        </div>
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
              <div style={{ fontSize: 10, color: "#333", marginTop: 8, fontStyle: "italic" }}>Para alterar, gira as transações em "Transações" no detalhe do ativo.</div>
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
        </div>
        {form.quantidade && form.precoMedio && (
          <div style={{ marginTop: 20, background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 20px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Preview</div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>Valor investido</span>
              <span className="font-syne" style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>€{(Number(form.quantidade) * Number(form.precoMedio)).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        )}
        {erro && <div style={{ marginTop: 16, padding: "10px 16px", background: "#ff005510", border: "1px solid #ff005330", borderRadius: 8, fontSize: 11, color: "#ff0055" }}>{erro}</div>}
        <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Cancelar</button>
          <button onClick={handleSave} disabled={saving} style={{ flex: 2, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: saving ? "#333" : "#fff", color: saving ? "#888" : "#000", border: "none", borderRadius: 10, cursor: saving ? "default" : "pointer" }}>
            {saving ? "A guardar..." : isEdit ? "Guardar Alterações" : "Adicionar Ativo"}
          </button>
        </div>
      </div>
    </div>
  );
}


const EMPTY_TX = { tipo: "compra", quantidade: "", preco: "", data: new Date().toISOString().slice(0, 10), nota: "", destinoId: "", precoDestino: "" };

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

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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

    if (isTroca) {
      const valor = quantidade * preco;
      const qtdDestino = valor / Number(novaTx.precoDestino);
      // Convenção 2 (custo transportado): a compra de destino herda o custo médio
      // do ativo de origem, não o valor de mercado — assim o total investido no
      // portfólio não duplica numa troca. A quantidade continua calculada a
      // valores de mercado (é a quantidade real de tokens recebidos).
      const custoTotalTransportado = quantidade * (Number(ativo.precoMedio) || 0);
      const custoTransportado = qtdDestino > 0 ? custoTotalTransportado / qtdDestino : 0;
      setTransacoes(t => [...t, { id, tipo: "venda", quantidade, preco, data: novaTx.data, nota: `Troca por ${destino?.nome || ""}` }]);
      setSwaps(s => [...s, {
        destinoId: novaTx.destinoId,
        transacao: { id: `${id}_dest`, tipo: "compra", quantidade: qtdDestino, preco: custoTransportado, data: novaTx.data, nota: `Troca de ${ativo.nome} (custo transportado)` },
      }]);
    } else {
      setTransacoes(t => [...t, { id, tipo: novaTx.tipo, quantidade, preco, data: novaTx.data, nota: novaTx.nota.trim() }]);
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
    width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8,
    padding: "10px 12px", fontSize: 12, color: "#fff", outline: "none", boxSizing: "border-box",
    fontFamily: "inherit", height: 38,
  };
  const labelStyle = { fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6, fontWeight: 700 };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, backdropFilter: "blur(6px)" }} onClick={onClose}>
      <div style={{ background: "#0d0d0d", border: "1px solid #222", borderRadius: 20, padding: "32px", width: "min(600px, 92vw)", maxHeight: "88vh", overflowY: "auto", boxSizing: "border-box" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 6 }}>Transações</div>
            <div className="font-syne" style={{ fontSize: 22, fontWeight: 800, color: "#fff" }}>{ativo.nome}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "1px solid #222", color: T.textMuted, borderRadius: 8, width: 36, height: 36, cursor: "pointer", fontSize: 16, flexShrink: 0 }}>✕</button>
        </div>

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
                <input type="date" value={novaTx.data} onChange={e => setNovaTx(f => ({ ...f, data: e.target.value }))} style={inputStyle} />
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
              <label style={labelStyle}>Data</label>
              <input type="date" value={novaTx.data} onChange={e => setNovaTx(f => ({ ...f, data: e.target.value }))} style={inputStyle} />
            </div>
          </div>
          )}

          {isTroca && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingTop: 4, borderTop: "1px solid #1a1a1a", marginTop: 4 }}>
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
                <div style={{ gridColumn: "1 / -1", fontSize: 10, color: "#00f0ff" }}>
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

          <button onClick={handleAdd} style={{ padding: "11px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: "#fff", color: "#000", border: "none", borderRadius: 8, cursor: "pointer" }}>+ Adicionar Transação</button>
        </div>
        {erro && <div style={{ marginBottom: 16, padding: "10px 16px", background: "#ff005510", border: "1px solid #ff005330", borderRadius: 8, fontSize: 11, color: "#ff0055" }}>{erro}</div>}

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
            const cor = tx.tipo === "compra" ? "#00ff66" : "#ff0055";
            const totalEur = Number(tx.quantidade) * Number(tx.preco);
            const isEditing = editingId === tx.id;
            if (isEditing) {
              return (
                <div key={tx.id} style={{ padding: "12px 14px", background: "#0f0f0f", border: "1px solid #333", borderRadius: 8, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: cor, background: `${cor}15`, border: `1px solid ${cor}30`, borderRadius: 3, padding: "2px 6px", textTransform: "uppercase" }}>{tx.tipo}</span>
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
                        style={{ padding: "4px 10px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: "#fff", color: "#000", border: "none", borderRadius: 5, cursor: "pointer" }}
                      >
                        Aplicar
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        style={{ padding: "4px 8px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: "#777", border: "1px solid #222", borderRadius: 5, cursor: "pointer" }}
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
                      <input type="date" value={editDraft.data} onChange={e => setEditDraft(d => ({ ...d, data: e.target.value }))} style={inputStyle} />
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
                  <span style={{ fontSize: 10, fontWeight: 700, color: cor, background: `${cor}15`, border: `1px solid ${cor}30`, borderRadius: 3, padding: "2px 6px", textTransform: "uppercase", flexShrink: 0 }}>{tx.tipo}</span>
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
          <button onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Cancelar</button>
          <button onClick={handleGuardar} disabled={saving} style={{ flex: 2, padding: "12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: saving ? "#333" : "#fff", color: saving ? "#888" : "#000", border: "none", borderRadius: 10, cursor: saving ? "default" : "pointer" }}>
            {saving ? "A guardar..." : "Guardar Transações"}
          </button>
        </div>
      </div>
    </div>
  );
}
