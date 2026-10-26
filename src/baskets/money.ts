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
