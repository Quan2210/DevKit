import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, processList, STEP_ORDER, type ListOptions } from "./list";

const o = (c: Partial<ListOptions> = {}): ListOptions => ({ ...DEFAULT_OPTIONS, ...c });
const run = (input: string, c: Partial<ListOptions> = {}) => {
  const r = processList(input, o(c), (n) => n - 1);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe("QA7 thứ tự bước cố định", () => {
  it("STEP_ORDER đúng 8 bước theo đặc tả", () => {
    expect([...STEP_ORDER]).toEqual([
      "split",
      "trim",
      "blank",
      "filter",
      "dedupe",
      "sort",
      "decorate",
      "join",
    ]);
  });
  it("tất cả bước bật: tách -> trim -> bỏ trống -> lọc -> loại trùng -> sắp xếp -> đánh số -> nối", () => {
    const r = run(" b , a ,, B, c ,x\n a ", {
      split: true,
      trim: true,
      removeBlank: true,
      filter: true,
      filterText: "x",
      filterKind: "excludes",
      dedupe: true,
      sort: true,
      number: true,
      numberStart: 1,
      prefix: "<",
      suffix: ">",
      join: true,
      joinSeparator: "|",
    });
    expect(r.text).toBe("1. <a>|2. <b>|3. <c>");
  });
  it("trim chạy trước bỏ trống (dòng chỉ có khoảng trắng bị bỏ) và trước loại trùng", () => {
    expect(run(" a \na\n  \n", { trim: true, removeBlank: true, dedupe: true }).text).toBe("a");
  });
  it("lọc chạy trước đánh số (số liên tục sau lọc)", () => {
    expect(
      run("a\nb\nc", { filter: true, filterText: "b", filterKind: "excludes", number: true }).text,
    ).toBe("1. a\n2. c");
  });
  it("bật 1 bước riêng lẻ không đụng bước khác", () => {
    expect(run("b\na\nA", { sort: true }).lines).toBe(3);
  });
});

describe("QA7 biên: rỗng, một dòng, CRLF", () => {
  it("rỗng", () => {
    const r = run("", { sort: true, dedupe: true, number: true, join: true });
    expect(r.text).toBe("");
    expect(r.stats.after).toBe(0);
  });
  it("chỉ xuống dòng", () => {
    expect(run("\n", { removeBlank: true }).lines).toBe(0);
    expect(run("\n\n", {}).stats.before).toBe(2);
  });
  it("CRLF/CR/LF trộn", () => {
    expect(run("a\r\nb\rc\nd", {}).text).toBe("a\nb\nc\nd");
  });
  it("tách với dấu phân tách nhiều ký tự, ký tự đặc biệt regex, và rỗng", () => {
    expect(run("a.*b.*c", { split: true, splitSeparator: ".*" }).text).toBe("a\nb\nc");
    expect(run("a,b", { split: true, splitSeparator: "" }).text).toBe("a,b");
    expect(run("a\tb", { split: true, splitSeparator: "\t" }).text).toBe("a\nb");
    expect(run("a,,b,", { split: true }).text).toBe("a\n\nb\n");
  });
  it("nối: dấu nối rỗng và chứa xuống dòng", () => {
    expect(run("a\nb", { join: true, joinSeparator: "" }).text).toBe("ab");
    expect(run("a\nb", { join: true, joinSeparator: "\n\n" }).text).toBe("a\n\nb");
  });
});

describe("QA7 sắp xếp tiếng Việt", () => {
  it("thứ tự a < ă < â < b, d < đ < e", () => {
    expect(run("â\nb\nă\na\nđ\ne\nd", { sort: true }).text.split("\n")).toEqual([
      "a",
      "ă",
      "â",
      "b",
      "d",
      "đ",
      "e",
    ]);
  });
  it("thanh điệu: a, à, ả, ã, á, ạ", () => {
    expect(run("ạ\ná\nã\nả\nà\na", { sort: true }).text.split("\n")).toEqual([
      "a",
      "à",
      "ả",
      "ã",
      "á",
      "ạ",
    ]);
  });
  it("Đà đứng sau Dz, trước Ea", () => {
    expect(run("Ea\nĐà\nDz\nDa", { sort: true }).text.split("\n")).toEqual([
      "Da",
      "Dz",
      "Đà",
      "Ea",
    ]);
  });
  it("giảm dần đảo ngược đúng", () => {
    expect(run("a\nb\nc", { sort: true, sortMode: "desc" }).text).toBe("c\nb\na");
  });
  it("tự nhiên: file2 < file10", () => {
    expect(run("file10\nfile2\nfile1", { sort: true, sortMode: "natural" }).text).toBe(
      "file1\nfile2\nfile10",
    );
    expect(run("file10\nfile2\nfile1", { sort: true, sortMode: "natural-desc" }).text).toBe(
      "file10\nfile2\nfile1",
    );
    expect(run("file10\nfile2", { sort: true, sortMode: "asc" }).text).toBe("file10\nfile2");
  });
  it("sắp xếp ổn định với khoá bằng nhau (không phân biệt hoa thường)", () => {
    expect(run("b\nA\na\nB", { sort: true }).text).toBe("A\na\nb\nB");
  });
  it("phân biệt hoa thường bật", () => {
    const t = run("b\nA\na\nB", { sort: true, caseSensitive: true }).text.split("\n");
    expect(new Set(t).size).toBe(4);
  });
  it("bỏ dấu khi so sánh: loại trùng 'Việt' = 'Viet'", () => {
    expect(run("Việt\nViet\nviet", { dedupe: true, stripMarks: true }).text).toBe("Việt");
  });
  it("loại trùng: 'đ' vs 'd' khác nhau khi không bỏ dấu, bằng nhau khi bỏ dấu", () => {
    expect(run("đa\nda", { dedupe: true }).lines).toBe(2);
    expect(run("đa\nda", { dedupe: true, stripMarks: true }).lines).toBe(1);
  });
  it("độ dài sắp xếp ổn định", () => {
    expect(run("ccc\na\nbb\nb", { sort: true, sortMode: "length-asc" }).text).toBe("a\nb\nbb\nccc");
    expect(run("ccc\na\nbb\nb", { sort: true, sortMode: "length-desc" }).text).toBe(
      "ccc\nbb\na\nb",
    );
  });
});

describe("QA7 chế độ loại trùng và thống kê", () => {
  it("first / unique / duplicates", () => {
    const text = "a\nb\nA\nc\nb";
    expect(run(text, { dedupe: true, dedupeMode: "first" }).text).toBe("a\nb\nc");
    expect(run(text, { dedupe: true, dedupeMode: "unique" }).text).toBe("c");
    expect(run(text, { dedupe: true, dedupeMode: "duplicates" }).text).toBe("a\nb");
  });
  it("thống kê trước/sau/trùng/trống/lọc", () => {
    const r = run("a\n\na\nb\nx", {
      removeBlank: true,
      filter: true,
      filterText: "x",
      filterKind: "excludes",
      dedupe: true,
    });
    expect(r.stats).toMatchObject({
      before: 5,
      blank: 1,
      filtered: 1,
      duplicates: 1,
      duplicateValues: 1,
      after: 2,
    });
  });
  it("dòng toàn khoảng trắng (không trim) giữ nguyên khi không bỏ trống", () => {
    expect(run("a\n  \nb", { dedupe: true }).lines).toBe(3);
  });
});

describe("QA7 đánh số / tiền tố / hậu tố", () => {
  it("đệm số 0 theo độ rộng số lớn nhất", () => {
    const input = Array.from({ length: 100 }, (_, i) => `x${i}`).join("\n");
    const lines = run(input, { number: true, numberPad: true }).text.split("\n");
    expect(lines[0]).toBe("001. x0");
    expect(lines[99]).toBe("100. x99");
  });
  it("bắt đầu từ 0, âm, số thập phân, NaN", () => {
    expect(run("a\nb", { number: true, numberStart: 0 }).text).toBe("0. a\n1. b");
    expect(run("a\nb\nc", { number: true, numberStart: -1 }).text).toBe("-1. a\n0. b\n1. c");
    expect(run("a", { number: true, numberStart: 2.9 }).text).toBe("2. a");
    expect(run("a", { number: true, numberStart: NaN }).text).toBe("1. a");
  });
  it("chỉ tiền tố/hậu tố khi tắt đánh số", () => {
    expect(run("a", { prefix: "[", suffix: "]" }).text).toBe("[a]");
  });
  it("tiền tố/hậu tố ký tự đặc biệt giữ nguyên (không bị coi là regex/replace)", () => {
    expect(run("a", { prefix: "$&", suffix: "$1" }).text).toBe("$&a$1");
  });
  it("đệm số với bắt đầu âm lớn: không cắt chữ số", () => {
    const t = run("a\nb\nc", { number: true, numberPad: true, numberStart: -100 }).text.split("\n");
    expect(t[0]!.startsWith("-100")).toBe(true);
  });
  it("[QA7-D5 Minor] số rất lớn không in dạng khoa học (1e21)", () => {
    const t = run("a", { number: true, numberStart: 1e21 }).text;
    expect(t).not.toMatch(/e\+/);
  });
});

describe("QA7 lọc và regex an toàn", () => {
  it("lọc chứa / loại trừ, không phân biệt hoa thường, có bỏ dấu", () => {
    expect(
      run("Hà Nội\nhanoi\nHuế", { filter: true, filterText: "ha", stripMarks: true }).text,
    ).toBe("Hà Nội\nhanoi");
    expect(run("Hà Nội\nhanoi\nHuế", { filter: true, filterText: "ha" }).text).toBe("hanoi");
  });
  it("lọc chuỗi chứa ký tự regex khi không bật regex", () => {
    expect(run("a.b\naxb", { filter: true, filterText: "a.b" }).text).toBe("a.b");
    expect(run("(a+)+\nx", { filter: true, filterText: "(a+)+" }).text).toBe("(a+)+");
  });
  it("regex hợp lệ, cờ i theo caseSensitive", () => {
    expect(run("Abc\nabd\nxyz", { filter: true, filterRegex: true, filterText: "^ab" }).text).toBe(
      "Abc\nabd",
    );
    expect(
      run("Abc\nabd\nxyz", {
        filter: true,
        filterRegex: true,
        filterText: "^ab",
        caseSensitive: true,
      }).text,
    ).toBe("abd");
  });
  it("regex sai cú pháp / quá dài / lồng nhau báo lỗi tiếng Việt, không ném", () => {
    for (const p of [
      "(",
      "[a",
      "a{2,1}",
      "x".repeat(201),
      "(a+)+",
      "(.*)*",
      "(\\w+\\s?)*",
      "(a*)+",
      "(a+){2,}",
    ]) {
      const r = processList("aaa", o({ filter: true, filterRegex: true, filterText: p }));
      expect(r.ok, p).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/[a-zà-ỹ]/i);
    }
  });
  it("regex lồng nhau chỉ chặn khi bật chế độ regex", () => {
    expect(processList("(a+)+", o({ filter: true, filterText: "(a+)+" })).ok).toBe(true);
  });
  it("[QA7-D4 Minor] regex dùng cờ u: \\- ngoài class vẫn chạy được nhờ lùi về chế độ không-u", () => {
    // Người dùng hay gõ \- ; lõi lùi về chế độ không-u nên mẫu vẫn khớp
    const r = processList("a-b", o({ filter: true, filterRegex: true, filterText: "a\\-b" }));
    expect(r.ok).toBe(true);
  });
  it("[L1] dòng NFD khớp mẫu NFC như lọc chuỗi thường", () => {
    const line = "Ha\u0300 Nội";
    const plain = run(line, { filter: true, filterText: "Hà" }).text;
    const regex = run(line, { filter: true, filterRegex: true, filterText: "Hà" }).text;
    expect(plain).toBe(line);
    expect(regex).toBe(line);
    expect(run(line, { filter: true, filterRegex: true, filterText: "Ha\u0300" }).text).toBe(line);
  });
  it("[L2] không lùi về chế độ không-u khi mẫu cần cờ u", () => {
    for (const p of ["\\p{Lettre}", "\\u{110000}", "(?<n>a)\\k<n>x\\-\\p{L}"]) {
      const r = processList("p{Lettre}", o({ filter: true, filterRegex: true, filterText: p }));
      expect(r.ok, p).toBe(false);
    }
    expect(run("a{2\nab", { filter: true, filterRegex: true, filterText: "a{2" }).text).toBe("a{2");
    expect(run("ab\nxy", { filter: true, filterRegex: true, filterText: "\\p{L}b" }).text).toBe(
      "ab",
    );
    expect(run("a-b", { filter: true, filterRegex: true, filterText: "a\\-b" }).text).toBe("a-b");
  });
  it("regex cho phép ^$ và dòng rỗng", () => {
    expect(
      run("a\n\nb", { filter: true, filterRegex: true, filterText: "^$", filterKind: "excludes" })
        .text,
    ).toBe("a\nb");
  });
});

describe("QA7 ReDoS: các mẫu chưa bị bộ chặn lồng nhau bắt", () => {
  // Đo thời gian trên 1 dòng ngắn; nếu mẫu bị chặn thì ok=false (tốt). Nếu cho chạy, ghi lại thời gian.
  // Hai mẫu ((a+))+$ và (a|a)+$ lọt qua bộ chặn: lõi đồng bộ không có giới hạn thời gian theo thiết kế,
  // bảo vệ nằm ở Worker (huỷ khi quá hạn) và e2e, nên không đo ở đây.
  const patterns = ["(a|aa)+$", "(a+b?)+$", "(?:a+)+$", "(a?){25}a{25}", "(a+)(?:a+)*$"];
  for (const p of patterns) {
    it(`[QA7-D3] mẫu ${p}: bị chặn hoặc chạy nhanh trên 'a'*23+'!'`, () => {
      const line = "a".repeat(23) + "!";
      const t0 = performance.now();
      const r = processList(line, o({ filter: true, filterRegex: true, filterText: p }));
      const dt = performance.now() - t0;
      if (r.ok) expect(dt, `chạy ${dt.toFixed(0)}ms (không bị chặn)`).toBeLessThan(150);
    });
  }
});

describe("QA7 hiệu năng 200 000 dòng", () => {
  const lines = Array.from(
    { length: 200_000 },
    (_, i) => `Mục ${(i * 7919) % 50_000} Việt ${i % 13}`,
  );
  const input = lines.join("\n");
  const time = (c: Partial<ListOptions>) => {
    const t0 = performance.now();
    const r = processList(input, o(c));
    const dt = performance.now() - t0;
    expect(r.ok).toBe(true);
    return dt;
  };
  it("sắp xếp asc < 3000ms", () => expect(time({ sort: true })).toBeLessThan(3000));
  it("sắp xếp tự nhiên + bỏ dấu < 4000ms", () =>
    expect(time({ sort: true, sortMode: "natural", stripMarks: true })).toBeLessThan(4000));
  it("loại trùng + bỏ dấu < 2500ms", () =>
    expect(time({ dedupe: true, stripMarks: true })).toBeLessThan(2500));
  it("tất cả bước < 5000ms", () =>
    expect(
      time({
        split: true,
        splitSeparator: " ",
        trim: true,
        removeBlank: true,
        filter: true,
        filterText: "Việt",
        dedupe: true,
        sort: true,
        number: true,
        numberPad: true,
        prefix: "- ",
        join: true,
      }),
    ).toBeLessThan(5000));
  it("lọc regex 200k dòng < 2000ms", () =>
    expect(
      time({ filter: true, filterRegex: true, filterText: "^Mục \\d+ Việt (1|2)$" }),
    ).toBeLessThan(2000));
  it("ngẫu nhiên giữ nguyên tập phần tử", () => {
    const r = processList(input, o({ sort: true, sortMode: "random" }));
    expect(r.ok && r.stats.after).toBe(200_000);
  });
});

describe("QA7 Unicode", () => {
  it("[QA7-D6 Minor] NFC và NFD của cùng một chữ được xem là một khi loại trùng?", () => {
    const r = processList("é\né", o({ dedupe: true }));
    expect(r.ok && r.lines).toBe(1);
  });
  it("emoji trong độ dài: sắp theo số ký tự hiển thị", () => {
    expect(run("😀\nab", { sort: true, sortMode: "length-asc" }).text).toBe("😀\nab");
  });
});
