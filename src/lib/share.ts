/**
 * Share links that carry options only. Each tool whitelists its own parameters and validates them on
 * read, so a link can never carry (or smuggle in) what the user typed: text, patterns, keys and
 * generated values are never serialised, and anything not in the whitelist is ignored.
 */

export type Parser<T> = (raw: string) => T | undefined;

/** One of a fixed list of values, else undefined. */
export const oneOf =
  <T extends string>(values: ReadonlyArray<T>): Parser<T> =>
  (raw) =>
    (values as ReadonlyArray<string>).includes(raw) ? (raw as T) : undefined;

/** A whole number within [min, max], else undefined. */
export const intBetween =
  (min: number, max: number): Parser<number> =>
  (raw) => {
    if (!/^\d{1,6}$/.test(raw)) return undefined;
    const value = Number(raw);
    return value >= min && value <= max ? value : undefined;
  };

/** "1" is on, "0" is off, anything else is ignored. */
export const flag: Parser<boolean> = (raw) =>
  raw === "1" ? true : raw === "0" ? false : undefined;

/** Read one whitelisted parameter; invalid or missing values give undefined. */
export function readParam<T>(
  params: URLSearchParams,
  key: string,
  parse: Parser<T>,
): T | undefined {
  const raw = params.get(key);
  return raw === null ? undefined : parse(raw);
}

/** `origin + pathname + ?options`. Keys with an undefined value are left out. */
export function buildShareUrl(
  origin: string,
  pathname: string,
  params: Readonly<Record<string, string | undefined>>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, value);
  }
  const text = query.toString();
  return `${origin}${pathname}${text === "" ? "" : `?${text}`}`;
}
