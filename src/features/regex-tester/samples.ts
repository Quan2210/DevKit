import type { MessageKey } from "../../i18n";

export interface RegexSample {
  id: "email" | "url" | "ipv4" | "uuid" | "isoDate";
  label: MessageKey;
  text: MessageKey;
  pattern: string;
  flags: string;
}

/** Patterns are data, not prose: they are shown in the pattern field exactly as written. */
export const SAMPLES: ReadonlyArray<RegexSample> = [
  {
    id: "email",
    label: "regex.sample.email",
    text: "regex.sampleText.email",
    pattern: "[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+",
    flags: "g",
  },
  {
    id: "url",
    label: "regex.sample.url",
    text: "regex.sampleText.url",
    pattern: "https?:\\/\\/[^\\s/$.?#][^\\s]*",
    flags: "gi",
  },
  {
    id: "ipv4",
    label: "regex.sample.ipv4",
    text: "regex.sampleText.ipv4",
    pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b",
    flags: "g",
  },
  {
    id: "uuid",
    label: "regex.sample.uuid",
    text: "regex.sampleText.uuid",
    pattern: "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b",
    flags: "gi",
  },
  {
    id: "isoDate",
    label: "regex.sample.isoDate",
    text: "regex.sampleText.isoDate",
    pattern: "\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b",
    flags: "g",
  },
];

export const REFERENCE: ReadonlyArray<readonly [string, MessageKey]> = [
  [".", "regex.ref.dot"],
  ["\\d  \\D", "regex.ref.digit"],
  ["\\w  \\W", "regex.ref.word"],
  ["\\s  \\S", "regex.ref.space"],
  ["^  $", "regex.ref.anchors"],
  ["\\b  \\B", "regex.ref.boundary"],
  ["[abc]  [^abc]  [a-z]", "regex.ref.class"],
  ["a|b", "regex.ref.alt"],
  ["*  +  ?", "regex.ref.quant"],
  ["{n}  {n,}  {n,m}", "regex.ref.count"],
  ["*?  +?  ??", "regex.ref.lazy"],
  ["(…)  (?<name>…)  (?:…)", "regex.ref.group"],
  ["(?=…)  (?!…)  (?<=…)  (?<!…)", "regex.ref.look"],
  ["\\1  \\k<name>", "regex.ref.backref"],
];
