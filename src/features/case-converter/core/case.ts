export type CaseKind =
  | "camel"
  | "pascal"
  | "snake"
  | "kebab"
  | "train"
  | "constant"
  | "title"
  | "sentence"
  | "dot"
  | "slug"
  | "lower"
  | "upper";

export const CASE_KINDS: ReadonlyArray<CaseKind> = [
  "camel",
  "pascal",
  "snake",
  "kebab",
  "train",
  "constant",
  "title",
  "sentence",
  "dot",
  "slug",
  "lower",
  "upper",
];

/**
 * Words of a phrase: split on anything that is not a letter or digit, then inside each piece on
 * lower→Upper (`fooBar`), the end of an acronym (`HTTPServer` → `HTTP`, `Server`) and digit→Upper
 * (`version2Beta`). A digit stays with the word before it, so `version2` is one word.
 */
export function splitWords(text: string): string[] {
  const words: string[] = [];
  for (const piece of text.normalize("NFC").split(/[^\p{L}\p{N}\p{M}]+/u)) {
    if (piece === "") continue;
    words.push(
      ...piece.split(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})|(?<=\p{N})(?=\p{Lu})/u),
    );
  }
  return words.filter(Boolean);
}

const capitalize = (word: string): string =>
  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Vietnamese without marks: NFD strips combining accents, and đ/Đ have no decomposition. */
export function removeMarks(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFC");
}

export function convertPhrase(text: string, kind: CaseKind): string {
  // Plain case changes keep the text as it is (spaces, punctuation, line breaks); only letters change.
  if (kind === "lower") return text.toLowerCase();
  if (kind === "upper") return text.toUpperCase();
  if (kind === "slug") {
    return splitWords(removeMarks(text))
      .map((word) => word.toLowerCase())
      .join("-");
  }
  const words = splitWords(text);
  const lower = words.map((word) => word.toLowerCase());
  switch (kind) {
    case "camel":
      return lower.map((word, i) => (i === 0 ? word : capitalize(word))).join("");
    case "pascal":
      return lower.map(capitalize).join("");
    case "snake":
      return lower.join("_");
    case "kebab":
      return lower.join("-");
    case "train":
      return lower.map(capitalize).join("-");
    case "constant":
      return lower.map((word) => word.toUpperCase()).join("_");
    case "title":
      return lower.map(capitalize).join(" ");
    case "sentence":
      return lower.map((word, i) => (i === 0 ? capitalize(word) : word)).join(" ");
    case "dot":
      return lower.join(".");
  }
}

/** With `perLine`, every line is its own phrase and blank lines stay blank, so line numbers hold. */
export function convertText(
  text: string,
  kind: CaseKind,
  perLine: boolean,
  stripMarks = false,
): string {
  const source = stripMarks ? removeMarks(text) : text;
  if (!perLine) return convertPhrase(source, kind);
  return source
    .split(/\r?\n/)
    .map((line) => convertPhrase(line, kind))
    .join("\n");
}
