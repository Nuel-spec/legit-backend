import { AuthError } from '../auth/service.js';

function integer(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new AuthError(400, 'INVALID_AMOUNT');
  return BigInt(value);
}

function safe(value: bigint) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new AuthError(409, 'TOTAL_OUT_OF_RANGE');
  return Number(value);
}

// Integer arithmetic keeps intermediate multiplication and addition exact.
export function subtotalMinor(lines: ReadonlyArray<{ priceMinor: number; quantity: number }>) {
  return safe(lines.reduce((sum, line) => sum + integer(line.priceMinor) * integer(line.quantity), 0n));
}

export function totalMinor(amounts: readonly number[]) {
  return safe(amounts.reduce((sum, amount) => sum + integer(amount), 0n));
}

// Largest-remainder allocation, proportional to item subtotals; lexical group key breaks ties.
export function allocateDelivery(feeMinor: number, portions: ReadonlyArray<{ key: string; subtotalMinor: number }>) {
  const fee = integer(feeMinor), total = integer(totalMinor(portions.map(p => p.subtotalMinor)));
  if (total === 0n || new Set(portions.map(p => p.key)).size !== portions.length) throw new AuthError(400, 'INVALID_AMOUNT');
  const allocated = portions.map(p => {
    const product = fee * integer(p.subtotalMinor);
    return { key: p.key, amount: product / total, remainder: product % total };
  });
  let remaining = fee - allocated.reduce((sum, p) => sum + p.amount, 0n);
  const ranked = [...allocated].sort((a,b) => a.remainder === b.remainder ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.remainder > b.remainder ? -1 : 1);
  for (const p of ranked) if (remaining > 0n) { p.amount++; remaining--; }
  return allocated.sort((a,b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0).map(p => ({ key:p.key,deliveryFeeMinor:safe(p.amount) }));
}

export function indicativeUsdMinor(ngnMinor: number, ngnMinorPerUsd: number) {
  const rate = integer(ngnMinorPerUsd);
  if (rate === 0n) throw new AuthError(400, 'INVALID_AMOUNT');
  // Round once, half up, to USD cents. No USD settlement or balance is created.
  return safe((integer(ngnMinor) * 100n * 2n + rate) / (rate * 2n));
}
