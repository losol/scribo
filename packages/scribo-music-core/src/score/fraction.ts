// Exact fractions for musical time: a whole note is 1, a dotted quarter 3/8.
// Kept reduced, with a positive denominator, so two equal lengths are equal.

export interface Fraction {
  readonly n: number;
  readonly d: number;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** A fraction, reduced. Throws for a zero denominator or numbers that aren't whole. */
export function frac(n: number, d = 1): Fraction {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0)
    throw new Error(`not a fraction: ${n}/${d}`);
  const sign = d < 0 ? -1 : 1;
  const g = gcd(n, d) || 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}

export const ZERO: Fraction = { n: 0, d: 1 };

export const add = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.n, a.d * b.d);
export const sum = (all: readonly Fraction[]): Fraction => all.reduce(add, ZERO);
/** Negative, zero or positive as a is less than, equal to or more than b. */
export const compare = (a: Fraction, b: Fraction): number => a.n * b.d - b.n * a.d;
export const equals = (a: Fraction, b: Fraction): boolean => compare(a, b) === 0;
export const toNumber = (a: Fraction): number => a.n / a.d;
export const format = (a: Fraction): string => (a.d === 1 ? String(a.n) : `${a.n}/${a.d}`);
