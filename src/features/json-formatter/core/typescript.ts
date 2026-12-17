/** JSON value to TypeScript declarations. Pure and deterministic: same JSON, same text. */

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const RESERVED = new Set(["class", "enum", "export", "interface", "type", "default", "function"]);

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function pascal(key: string): string {
  const words = key.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const name = words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  return /^[A-Za-z_]/.test(name) ? name : `T${name}`;
}

/** "users" to "User", "addresses" to "Address": names the element type of an array. */
function singular(name: string): string {
  if (/ies$/i.test(name) && name.length > 4) return `${name.slice(0, -3)}y`;
  if (/(s|x|z|ch|sh)es$/i.test(name) && name.length > 4) return name.slice(0, -2);
  if (/s$/i.test(name) && !/ss$/i.test(name) && name.length > 3) return name.slice(0, -1);
  return name;
}

const propertyKey = (key: string) =>
  IDENTIFIER.test(key) && !RESERVED.has(key) ? key : JSON.stringify(key);

interface Context {
  /** name to rendered body, in the order interfaces are first needed */
  declarations: Map<string, string>;
}

/** Type text for a set of sample values (the elements of an array, or one value). */
function typeOf(samples: unknown[], hint: string, ctx: Context): string {
  const parts = new Set<string>();
  const objects = samples.filter(isObject);
  for (const sample of samples) {
    if (sample === null) parts.add("null");
    else if (typeof sample === "string") parts.add("string");
    else if (typeof sample === "number") parts.add("number");
    else if (typeof sample === "boolean") parts.add("boolean");
  }
  const arrays = samples.filter(Array.isArray);
  if (arrays.length > 0) {
    const items = arrays.flat();
    const inner = items.length === 0 ? "unknown" : typeOf(items, singular(hint), ctx);
    parts.add(inner.includes(" | ") ? `(${inner})[]` : `${inner}[]`);
  }
  if (objects.length > 0) parts.add(objectInterface(objects, hint, ctx));
  return [...parts].join(" | ") || "unknown";
}

/** One interface for all the objects seen at a place; keys missing from some become optional. */
function objectInterface(
  objects: Array<Record<string, unknown>>,
  hint: string,
  ctx: Context,
): string {
  const keys: string[] = [];
  for (const object of objects)
    for (const key of Object.keys(object)) if (!keys.includes(key)) keys.push(key);
  // Reserve the slot first so nested interfaces come after their parent in the output.
  const placeholder = `\u0000${ctx.declarations.size}`;
  const base = pascal(hint) || "Item";
  let claimed = base;
  for (let n = 2; ctx.declarations.has(claimed); n += 1) claimed = `${base}${n}`;
  ctx.declarations.set(claimed, placeholder);
  const lines = keys.map((key) => {
    const present = objects.filter((o) => Object.prototype.hasOwnProperty.call(o, key));
    const optional = present.length < objects.length;
    const type = typeOf(
      present.map((o) => o[key]),
      key,
      ctx,
    );
    return `  ${propertyKey(key)}${optional ? "?" : ""}: ${type};`;
  });
  const body = keys.length === 0 ? "{}" : `{\n${lines.join("\n")}\n}`;
  ctx.declarations.set(claimed, body);
  return claimed;
}

export function toTypeScript(value: unknown, rootName = "Root"): string {
  const ctx: Context = { declarations: new Map() };
  const root = pascal(rootName) || "Root";
  let aliasLine = "";
  if (isObject(value)) {
    objectInterface([value], root, ctx);
  } else if (Array.isArray(value) && value.some(isObject) && value.every((v) => isObject(v))) {
    objectInterface(
      value as Array<Record<string, unknown>>,
      singular(root) === root ? `${root}Item` : singular(root),
      ctx,
    );
    const itemName = [...ctx.declarations.keys()][0]!;
    aliasLine = `export type ${root} = ${itemName}[];`;
  } else {
    aliasLine = `export type ${root} = ${typeOf([value], root, ctx)};`;
  }
  const blocks = [...ctx.declarations.entries()].map(([name, body]) =>
    body.startsWith("{") ? `export interface ${name} ${body}` : body,
  );
  return [...blocks, ...(aliasLine ? [aliasLine] : [])].join("\n\n") + "\n";
}
