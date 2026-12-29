import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../i18n/useT";
import { listViewable, openingOrder, type Listing, type Picked } from "../../lib/io/fileSet";
import type { Result, ToolError } from "../../lib/result";
import type { Assets } from "./assets";

export interface FileSetOptions {
  /** Lower-case extensions that are listed, with the dot. */
  extensions: readonly string[];
  /** Opened first when present, e.g. "index.html". */
  preferred: string;
  /** Shown when the picked files hold nothing viewable. */
  noneMessage: string;
  read: (file: File) => Promise<Result<string, ToolError>>;
  /** The editor content: it is the content of the active file while a set is open. */
  text: string;
  /** `listed` is true for a file of an open list, whose text must not be saved as a draft. */
  setText: (next: string, listed: boolean) => void;
  /** A list or a file replaced text that belonged to no opened file (offer to undo). */
  onReplace: (previous: string) => void;
  /** A file of the set is now in the editor. */
  onShow?: (path: string, text: string) => void;
}

interface OpenSet extends Listing {
  /** Differs for every opening, so two folders with the same file names never share an editor. */
  id: number;
  assets: Assets;
  capped: boolean;
  unreadable: number;
}

/** The editor turns CRLF into LF; that alone is not an edit. */
const lines = (text: string) => text.replace(/\r\n?/g, "\n");

/** Text of a file as it was read, and as the user left it (edits live only in memory). */
interface Copy {
  original: string;
  current: string;
}

export function useFileSet(options: FileSetOptions) {
  const t = useT();
  const [set, setSet] = useState<OpenSet | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [copies, setCopies] = useState<ReadonlyMap<string, Copy>>(new Map());
  const [error, setError] = useState<string | null>(null);
  /** An action that would drop edited files, waiting for confirmation. */
  const [pending, setPending] = useState<(() => void) | null>(null);
  const request = useRef(0);
  // Reading a file takes time: what is in the editor when it finishes is what must be kept.
  const latest = useRef({ text: options.text, active, options });
  useEffect(() => {
    latest.current = { text: options.text, active, options };
  });

  const modified = useMemo(() => {
    const paths = new Set<string>();
    for (const [path, copy] of copies) {
      const current = path === active ? options.text : copy.current;
      if (lines(current) !== lines(copy.original)) paths.add(path);
    }
    return paths;
  }, [copies, active, options.text]);

  const reset = () => {
    request.current += 1;
    setSet(null);
    setActive(null);
    setCopies(new Map());
    setError(null);
  };

  const guard = (action: () => void) => {
    if (modified.size > 0) setPending(() => action);
    else action();
  };

  /** Keeps the editor text for the file it belongs to. */
  const stash = (from: ReadonlyMap<string, Copy>) => {
    const { text, active: path } = latest.current;
    const next = new Map(from);
    const copy = path === null ? undefined : next.get(path);
    if (copy && path !== null) next.set(path, { ...copy, current: text });
    return next;
  };

  const show = (path: string, text: string) => {
    setActive(path);
    setError(null);
    latest.current.options.setText(text, true);
    latest.current.options.onShow?.(path, text);
  };

  const select = async (path: string) => {
    if (!set) return;
    // Going back to the shown file cancels a slower read still on its way.
    if (path === latest.current.active) {
      request.current += 1;
      return;
    }
    const item = set.listed.find((entry) => entry.path === path);
    if (!item) return;
    const ticket = (request.current += 1);
    let copy = copies.get(path);
    if (!copy) {
      const result = await latest.current.options.read(item.file);
      if (ticket !== request.current) return;
      if (!result.ok) return setError(`${path}: ${result.error.message}`);
      copy = { original: result.value, current: result.value };
    }
    const opened = copy;
    setCopies((previous) => stash(previous).set(path, opened));
    show(path, opened.current);
  };

  const openSingle = async (file: File) => {
    const ticket = (request.current += 1);
    const result = await latest.current.options.read(file);
    if (ticket !== request.current) return;
    if (!result.ok) return setError(result.error.message);
    reset();
    latest.current.options.setText(result.value, false);
  };

  const openSet = async ({ files, capped = false, unreadable = 0 }: Picked) => {
    const listing = listViewable(files, latest.current.options.extensions);
    const ticket = (request.current += 1);
    let failure = latest.current.options.noneMessage;
    for (const item of openingOrder(listing.listed, latest.current.options.preferred)) {
      const result = await latest.current.options.read(item.file);
      if (ticket !== request.current) return;
      if (!result.ok) {
        failure = `${item.path}: ${result.error.message}`;
        continue;
      }
      const { text, active: previous } = latest.current;
      if (previous === null && text !== "") latest.current.options.onReplace(text);
      const assets = new Map(files.map((entry) => [entry.path, entry.file]));
      setSet({ ...listing, id: ticket, assets, capped, unreadable });
      setCopies(new Map([[item.path, { original: result.value, current: result.value }]]));
      return show(item.path, result.value);
    }
    setError(failure);
  };

  const open = (picked: Picked) => {
    const { files, folder } = picked;
    if (files.length === 0) {
      if (folder) setError(latest.current.options.noneMessage);
      return;
    }
    if (!folder && files.length === 1) guard(() => void openSingle(files[0]!.file));
    else guard(() => void openSet(picked));
  };

  // A drop is read after the handler returns: it must see the state of when it lands, not of the drop.
  const latestOpen = useRef(open);
  useEffect(() => {
    latestOpen.current = open;
  });

  /** For a drop still being walked: anything opened or chosen meanwhile wins over it. */
  const openDropped = async (walking: Promise<Picked>) => {
    const ticket = (request.current += 1);
    const picked = await walking;
    if (ticket === request.current) latestOpen.current(picked);
  };

  return {
    set,
    active,
    /** Keys the editor: a new one for every file of every opening. */
    editorKey: set ? `${set.id}:${active}` : "",
    openDropped: (walking: Promise<Picked>) => void openDropped(walking),
    modified,
    error: error === null ? null : error || t("file.readFailed"),
    open,
    select: (path: string) => void select(path),
    /** Closes the list, asking first when files were edited; the shown file stays unless `after` replaces it. */
    close: (after?: () => void) =>
      guard(() => {
        reset();
        after?.();
      }),
    confirmOpen: pending !== null,
    confirm: () => {
      setPending(null);
      pending?.();
    },
    cancel: () => setPending(null),
  };
}

export type FileSetState = ReturnType<typeof useFileSet>;
