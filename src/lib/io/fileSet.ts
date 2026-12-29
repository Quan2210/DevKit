/**
 * A folder or a list of files the user picked: collecting them, choosing which ones to list and
 * resolving relative references between them. Everything stays in the browser.
 */

export interface SetFile {
  /** Path inside the opened folder, "/" separated; just the name for loose files. */
  path: string;
  file: File;
}

export const MAX_LISTED_FILES = 500;
/** Stops walking a huge dropped folder (assets included). */
export const MAX_SET_FILES = 20_000;

/** Hidden files and folders and `node_modules` are never listed or used as assets. */
export function isSkipped(path: string): boolean {
  return path.split("/").some((part) => part.startsWith(".") || part === "node_modules");
}

/** Drops the folder name that every file starts with, so paths are relative to the chosen folder. */
function stripCommonRoot(files: SetFile[]): SetFile[] {
  const root = files[0]?.path.split("/")[0];
  if (!root || !files.every((item) => item.path.startsWith(`${root}/`))) return files;
  return files.map((item) => ({ ...item, path: item.path.slice(root.length + 1) }));
}

export interface Picked {
  files: SetFile[];
  /** A folder was chosen: the list is shown even when it holds a single file. */
  folder: boolean;
  /** The dropped folder was too big to walk completely. */
  capped?: boolean;
  /** Dropped files the browser could not read. */
  unreadable?: number;
}

function toPicked(files: SetFile[], folder: boolean): Picked {
  // A single file picked by name opens whatever it is called.
  if (!folder && files.length === 1) return { files, folder };
  // The chosen folder's own name does not make everything in it hidden.
  const relative = folder ? stripCommonRoot(files) : files;
  return { files: relative.filter((item) => !isSkipped(item.path)), folder };
}

/** From an `<input type="file">`, with or without `webkitdirectory`. */
export function fromFileList(list: ArrayLike<File> | null | undefined): Picked {
  const files = Array.from(list ?? []).map((file) => ({
    path: file.webkitRelativePath || file.name,
    file,
  }));
  return toPicked(
    files,
    files.some((item) => item.path.includes("/")),
  );
}

interface Walked {
  files: SetFile[];
  capped: boolean;
  unreadable: number;
}

/** One entry that cannot be read is counted and skipped; the rest of the folder still opens. */
async function walk(entry: FileSystemEntry, prefix: string, out: Walked): Promise<void> {
  // What the user dropped is kept whatever its name; hidden things inside it are not.
  if (prefix !== "" && isSkipped(entry.name)) return;
  if (out.files.length >= MAX_SET_FILES) {
    out.capped = true;
    return;
  }
  const path = `${prefix}${entry.name}`;
  try {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      out.files.push({ path, file });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries returns batches (100 in Chrome) until it returns an empty one.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (batch.length === 0) return;
      for (const child of batch) await walk(child, `${path}/`, out);
    }
  } catch {
    out.unreadable += 1;
  }
}

/**
 * From a drop. The entries are taken before the first `await`: the browser empties the DataTransfer
 * as soon as the drop handler returns.
 */
export async function fromDataTransfer(data: DataTransfer | null | undefined): Promise<Picked> {
  const entries = Array.from(data?.items ?? [])
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (!entries.some((entry) => entry.isDirectory)) return fromFileList(data?.files);
  const out: Walked = { files: [], capped: false, unreadable: 0 };
  for (const entry of entries) await walk(entry, "", out);
  // Keep the folder name only when several things were dropped together.
  // `walk` has already left out hidden things, except what was dropped by name.
  return {
    files: stripCommonRoot(out.files),
    folder: true,
    capped: out.capped,
    unreadable: out.unreadable,
  };
}

const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** Root files first, then folder by folder, each by name. */
export function comparePaths(a: string, b: string): number {
  return collator.compare(folderOf(a), folderOf(b)) || collator.compare(baseName(a), baseName(b));
}

export interface Listing {
  listed: SetFile[];
  /** Files that are not listed (other types); they can still be used as assets. */
  others: number;
  truncated: boolean;
}

export function listViewable(files: SetFile[], extensions: readonly string[]): Listing {
  const viewable = files
    .filter((item) => extensions.some((ext) => item.path.toLowerCase().endsWith(ext)))
    .sort((a, b) => comparePaths(a.path, b.path));
  return {
    listed: viewable.slice(0, MAX_LISTED_FILES),
    others: files.length - viewable.length,
    truncated: viewable.length > MAX_LISTED_FILES,
  };
}

/** The order to try when opening a set: the preferred name closest to the root, then the list. */
export function openingOrder(listed: SetFile[], preferred: string): SetFile[] {
  const depth = (path: string) => path.split("/").length;
  const main = listed
    .filter((item) => baseName(item.path).toLowerCase() === preferred.toLowerCase())
    .sort((a, b) => depth(a.path) - depth(b.path))[0];
  return main ? [main, ...listed.filter((item) => item !== main)] : listed;
}

/**
 * The path in the set that `ref`, written in the file at `from`, points to. Null for anything that is
 * not a relative (or root-relative) file reference, or that climbs above the opened folder.
 */
export function resolvePath(from: string, ref: string): string | null {
  const value = ref.trim();
  if (value === "" || value.startsWith("#") || value.startsWith("?")) return null;
  if (value.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  const clean = value.split(/[?#]/)[0]!;
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const raw of clean.split("/")) {
    let part = raw;
    try {
      part = decodeURIComponent(raw);
    } catch {
      // A lone "%" is part of the file name.
    }
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.length === 0 ? null : parts.join("/");
}
