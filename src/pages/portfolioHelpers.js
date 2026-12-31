export function getCatColors(T) {
  return {
    Crypto: T.orange,
    ETF:    T.violet,
    Acoes:  T.cyan,
    Outro:  T.amber,
  };
}

export const fmtPctSafe = (v) => {
  if (v == null || isNaN(v) || Math.abs(v) > 1000) return "N/D";
  return `${Math.abs(v).toFixed(2)}%`;
};


export function getPL(pos) {
  const invested = (Number(pos?.precoMedio) || 0) * (Number(pos?.quantidade) || 0);
  const current  = (Number(pos?.precoActual) || 0) * (Number(pos?.quantidade) || 0);
  return { invested, current, pl: current - invested, pct: invested > 0 ? ((current - invested) / invested) * 100 : 0 };
}


export function getAlerta(pos) {
  if (pos?.precoAlvoCima && pos.precoActual >= pos.precoAlvoCima) {
    return { tipo: "cima", valor: pos.precoAlvoCima, cor: "var(--v-emerald)", label: `Alvo ↑ €${pos.precoAlvoCima}` };
  }
  if (pos?.precoAlvoBaixo && pos.precoActual <= pos.precoAlvoBaixo) {
    return { tipo: "baixo", valor: pos.precoAlvoBaixo, cor: "var(--v-rose)", label: `Alvo ↓ €${pos.precoAlvoBaixo}` };
  }
  return null;
}


export const PRESETS_ALOCACAO = {
  "Core ETF (80/15/5)": { ETF: 80, Crypto: 15, Outro: 5 },
  "Equilibrado (60/30/10)": { ETF: 60, Crypto: 30, Outro: 10 },
  "Cripto Agressivo (20/70/10)": { ETF: 20, Crypto: 70, Outro: 10 },
};


export const TIPO_PARA_CATEGORIA = { crypto: "Crypto", indice: "ETF", acao: "Acoes", commodity: "Outro" };

export function formatarPreco(price, unidade) {
  if (price == null) return "—";
  const casas = price < 0.001 ? 8 : price < 1 ? 6 : price < 10 ? 4 : 2;
  const num = Number(price).toLocaleString("pt-PT", { maximumFractionDigits: casas });
  return unidade === "pts" ? `${num} pts` : `€${num}`;
}


export function squarify(items, x, y, w, h) {
  if (!items.length) return [];
  if (items.length === 1) return [{ ...items[0], x, y, w, h }];

  const total = items.reduce((s, it) => s + it.value, 0);
  const area = w * h;

  // Divide a lista ao meio por valor acumulado, tentando equilibrar as duas metades
  let acc = 0, splitIdx = 1;
  for (let i = 0; i < items.length; i++) {
    acc += items[i].value;
    if (acc >= total / 2) { splitIdx = i + 1; break; }
  }
  const first = items.slice(0, splitIdx);
  const rest = items.slice(splitIdx);
  const firstTotal = first.reduce((s, it) => s + it.value, 0);
  const firstFrac = firstTotal / total;

  if (w >= h) {
    const wFirst = w * firstFrac;
    return [
      ...layoutColumn(first, x, y, wFirst, h),
      ...(rest.length ? squarify(rest, x + wFirst, y, w - wFirst, h) : []),
    ];
  } else {
    const hFirst = h * firstFrac;
    return [
      ...layoutRow(first, x, y, w, hFirst),
      ...(rest.length ? squarify(rest, x, y + hFirst, w, h - hFirst) : []),
    ];
  }
}


export function layoutColumn(items, x, y, w, h) {
  const total = items.reduce((s, it) => s + it.value, 0);
  let curY = y;
  return items.map(it => {
    const itH = total > 0 ? (it.value / total) * h : 0;
    const rect = { ...it, x, y: curY, w, h: itH };
    curY += itH;
    return rect;
  });
}


export function layoutRow(items, x, y, w, h) {
  const total = items.reduce((s, it) => s + it.value, 0);
  let curX = x;
  return items.map(it => {
    const itW = total > 0 ? (it.value / total) * w : 0;
    const rect = { ...it, x: curX, y, w: itW, h };
    curX += itW;
    return rect;
  });
}

