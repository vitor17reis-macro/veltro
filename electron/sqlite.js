function sqlStr(val) {
  if (val === null || val === undefined || val === '') return 'NULL';
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function mapCategoryToTrackerBucket(catName = '') {
  const n = catName.trim().toLowerCase();
  if (n === 'habitação' || n === 'habitacao' || n === 'renda') return 'd_renda';
  if (n === 'alimentação' || n === 'alimentacao') return 'd_alimentacao';
  if (n === 'transportes' || n === 'transporte' || n === 'carro') return 'd_transporte';
  if (n === 'saúde' || n === 'saude' || n === 'seguros') return 'd_saude';
  if (n === 'lazer') return 'd_lazer';
  return 'd_outros';
}

function mapInvestmentToTrackerBucket(catName = '', accName = '', toAccName = '') {
  const combined = `${catName} ${accName} ${toAccName}`.toLowerCase();
  if (/cripto|crypto|btc|eth/.test(combined)) return 'crypto';
  if (/carro|ve[ií]culo|auto/.test(combined)) return 'car';
  if (/casa|im[oó]vel|imobili/.test(combined)) return 'cas';
  if (/maneio|emerg[eê]ncia|reserva|poupan[cç]a/.test(combined) && !/carro|casa/.test(combined)) return 'fm';
  return 'sp';
}

function computeCashboardAggregates(accounts, categories, transactions) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const byPlanM = {};
  const byYearMonth = {};
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

  for (const tx of transactions) {
    if (!tx.date || tx.date.length < 7) continue;
    const ym = tx.date.slice(0, 7);
    const [yrStr, moStr] = ym.split('-');
    const yr = Number(yrStr);
    const mo = Number(moStr);
    if (!yr || !mo) continue;

    // Mês 1 do plano = Abril 2026
    const planM = (yr - 2026) * 12 + (mo - 4) + 1;
    const catObj = catMap.get(tx.category);
    const catName = catObj ? catObj.name : (tx.category || '');
    const accName = accMap.get(tx.account_id)?.name || '';
    const toAccName = accMap.get(tx.to_account_id)?.name || '';
    const amt = Number(tx.amount) || 0;

    const ensureBucket = (obj, key) => {
      if (!obj[key]) {
        obj[key] = {
          sal_real: 0,
          d_renda: 0,
          d_alimentacao: 0,
          d_transporte: 0,
          d_saude: 0,
          d_lazer: 0,
          d_outros: 0,
          desp_real: 0,
          fm: 0,
          sp: 0,
          car: 0,
          cas: 0,
          crypto: 0,
          livre: 0,
          txCount: 0,
        };
      }
      return obj[key];
    };

    const targets = [ensureBucket(byYearMonth, ym)];
    if (planM >= 1 && planM <= 1200) targets.push(ensureBucket(byPlanM, planM));

    for (const b of targets) {
      b.txCount += 1;
      if (tx.type === 'income') {
        b.sal_real = r2(b.sal_real + amt);
      } else if (tx.type === 'expense') {
        const dk = mapCategoryToTrackerBucket(catName);
        b[dk] = r2(b[dk] + amt);
        b.desp_real = r2(b.desp_real + amt);
      } else if (tx.type === 'savings' || tx.type === 'investment') {
        const ik = mapInvestmentToTrackerBucket(catName, accName, toAccName);
        b[ik] = r2(b[ik] + amt);
      }
    }
  }

  for (const obj of [byPlanM, byYearMonth]) {
    for (const k of Object.keys(obj)) {
      const b = obj[k];
      const inv = b.fm + b.sp + b.car + b.cas + b.crypto;
      b.livre = r2(b.sal_real - b.desp_real - inv);
    }
  }

  return { byPlanM, byYearMonth };
}

module.exports = {
  sqlStr,
  mapCategoryToTrackerBucket,
  mapInvestmentToTrackerBucket,
  computeCashboardAggregates,
};
