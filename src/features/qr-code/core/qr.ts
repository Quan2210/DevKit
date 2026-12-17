import { translate, DEFAULT_LOCALE, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import {
  dataCodewords,
  interleave,
  maxUnits,
  pickMode,
  pickVersion,
  unitCount,
  type QrMode,
} from "./encode";
import { createMatrix, drawCodewords, finish, type QrMatrix } from "./matrix";
import type { EccLevel } from "./tables";

export { ECC_LEVELS, type EccLevel } from "./tables";
export type { QrMode } from "./encode";

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);
const invalid = (message: string) => fail<ToolError>({ kind: "validation", message });

export interface QrCode extends QrMatrix {
  ecl: EccLevel;
  mask: number;
  mode: QrMode;
}

/**
 * Encodes text as a QR Code: the shortest of numeric, alphanumeric and byte (UTF-8) mode, the smallest
 * version that fits at the chosen error-correction level, and the mask with the lowest penalty.
 */
export function encodeQr(text: string, ecl: EccLevel): Result<QrCode> {
  if (text === "") return invalid(t("qr.errEmpty"));
  const mode = pickMode(text);
  const version = pickVersion(text, mode, ecl);
  if (version === undefined) {
    return invalid(
      t("qr.errTooLong", {
        count: unitCount(text, mode),
        max: maxUnits(mode, ecl),
        unit: t(mode === "byte" ? "qr.unitByte" : "qr.unitChar"),
        level: ecl,
      }),
    );
  }
  const codewords = interleave(dataCodewords(text, mode, version, ecl), version, ecl);
  const matrix = createMatrix(version);
  drawCodewords(matrix, codewords);
  const mask = finish(matrix, ecl);
  return ok({ ...matrix, ecl, mask, mode });
}
