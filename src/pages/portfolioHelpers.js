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
  const invested = pos.precoMedio * pos.quantidade;
  const current  = pos.precoActual * pos.quantidade;
  return { invested, current, pl: current - invested, pct: invested > 0 ? ((current - invested) / invested) * 100 : 0 };
}


export function getAlerta(pos) {
  if (pos.precoAlvoCima && pos.precoActual >= pos.precoAlvoCima) return { tipo: "cima", valor: pos.precoAlvoCima };
  if (pos.precoAlvoBaixo && pos.precoActual <= pos.precoAlvoBaixo) return { tipo: "baixo", valor: pos.precoAlvoBaixo };
  return null;
}


export const PRESETS_ALOCACAO = {
  "Conservador": { ETF: 70, Crypto: 10, Acoes: 15, Outro: 5 },
  "Equilibrado": { ETF: 45, Crypto: 30, Acoes: 20, Outro: 5 },
  "Agressivo": { ETF: 20, Crypto: 55, Acoes: 20, Outro: 5 },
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

