/**
 * Dependency-free rendering of simple TeX math to Unicode text. It covers what appears in everyday notes
 * (Greek letters, operators, fractions, roots, sub/superscripts), not full TeX: anything it does not know
 * stays as typed. It never loads a script, font or stylesheet from anywhere.
 */
const SYMBOLS: Readonly<Record<string, string>> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
  times: "×",
  cdot: "·",
  div: "÷",
  pm: "±",
  mp: "∓",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  approx: "≈",
  equiv: "≡",
  sim: "∼",
  propto: "∝",
  infty: "∞",
  partial: "∂",
  nabla: "∇",
  sum: "∑",
  prod: "∏",
  int: "∫",
  oint: "∮",
  forall: "∀",
  exists: "∃",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  supset: "⊃",
  subseteq: "⊆",
  supseteq: "⊇",
  cup: "∪",
  cap: "∩",
  emptyset: "∅",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  leftrightarrow: "↔",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  mapsto: "↦",
  ldots: "…",
  cdots: "⋯",
  dots: "…",
  degree: "°",
  circ: "∘",
  land: "∧",
  lor: "∨",
  neg: "¬",
  angle: "∠",
  perp: "⊥",
  parallel: "∥",
  sqrt: "√",
  lbrace: "{",
  rbrace: "}",
  ",": " ",
  ";": " ",
  " ": " ",
  quad: "  ",
  qquad: "    ",
};

const SUPER: Readonly<Record<string, string>> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
  x: "ˣ",
  y: "ʸ",
  a: "ᵃ",
  b: "ᵇ",
  c: "ᶜ",
  d: "ᵈ",
  e: "ᵉ",
  k: "ᵏ",
  m: "ᵐ",
  t: "ᵗ",
};
const SUB: Readonly<Record<string, string>> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  n: "ₙ",
  m: "ₘ",
  o: "ₒ",
  x: "ₓ",
  t: "ₜ",
};

/** Reads one `{...}` group (balanced) or one character starting at `i`; returns [content, nextIndex]. */
function readArg(src: string, i: number): [string, number] {
  while (src[i] === " ") i++;
  if (i >= src.length) return ["", i];
  if (src[i] === "{") {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}" && --depth === 0) return [src.slice(i + 1, j), j + 1];
    }
    return [src.slice(i + 1), src.length];
  }
  if (src[i] === "\\") {
    const name = /^\\[a-zA-Z]+/.exec(src.slice(i))?.[0] ?? src.slice(i, i + 2);
    return [name, i + name.length];
  }
  return [src[i]!, i + 1];
}

const wrap = (text: string) => (text.length > 1 && /[\s+\-=*/]/.test(text) ? `(${text})` : text);

function script(text: string, table: Readonly<Record<string, string>>, mark: string): string {
  const chars = [...text];
  if (chars.every((char) => table[char] !== undefined)) return chars.map((c) => table[c]).join("");
  return `${mark}${wrap(text)}`;
}

/** Converts a TeX fragment (without the `$` delimiters) to plain Unicode text. */
export function texToText(tex: string, depth = 0): string {
  if (depth > 8) return tex;
  let out = "";
  for (let i = 0; i < tex.length;) {
    const char = tex[i]!;
    if (char === "\\") {
      const name = /^[a-zA-Z]+/.exec(tex.slice(i + 1))?.[0] ?? tex[i + 1] ?? "";
      i += 1 + name.length;
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const [a, ai] = readArg(tex, i);
        const [b, bi] = readArg(tex, ai);
        i = bi;
        out += `${wrap(texToText(a, depth + 1))}⁄${wrap(texToText(b, depth + 1))}`;
      } else if (name === "sqrt") {
        const [a, ai] = readArg(tex, i);
        i = ai;
        const inner = texToText(a, depth + 1);
        out += `√${inner.length > 1 ? `(${inner})` : inner}`;
      } else if (
        name === "text" ||
        name === "mathrm" ||
        name === "mathbf" ||
        name === "operatorname"
      ) {
        const [a, ai] = readArg(tex, i);
        i = ai;
        out += texToText(a, depth + 1);
      } else if (name === "left" || name === "right") {
        // \left( \right) : keep the delimiter, drop the sizing command
      } else {
        out += SYMBOLS[name] ?? `\\${name}`;
      }
      continue;
    }
    if (char === "^" || char === "_") {
      const [arg, next] = readArg(tex, i + 1);
      i = next;
      const inner = texToText(arg, depth + 1);
      out += char === "^" ? script(inner, SUPER, "^") : script(inner, SUB, "_");
      continue;
    }
    if (char === "{" || char === "}") {
      i++;
      continue;
    }
    out += char;
    i++;
  }
  return out;
}

export interface MathSegment {
  kind: "text" | "inline" | "block";
  value: string;
}

// $$...$$ may span lines; $...$ stays on one line, must not start/end with a space and must not be
// followed by a digit, so "costs $5 and $10" is not math.
const MATH = /\$\$([\s\S]+?)\$\$|(?<![\\$])\$(?![\s$])((?:\\.|[^$\n\\])+?)(?<![\s\\])\$(?![\d$])/g;

/** Splits text into plain text and math spans. Returns a single text segment when there is no math. */
export function splitMath(text: string): MathSegment[] {
  if (!text.includes("$")) return [{ kind: "text", value: text }];
  const out: MathSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(MATH)) {
    const start = match.index ?? 0;
    if (start > last) out.push({ kind: "text", value: text.slice(last, start) });
    const block = match[1] !== undefined;
    out.push({
      kind: block ? "block" : "inline",
      value: texToText((match[1] ?? match[2] ?? "").trim()),
    });
    last = start + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}
