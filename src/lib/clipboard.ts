export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

export type ClipboardWriteResult = "copied" | "unavailable" | "failed";

export interface CopyResetTimer {
  schedule(): void;
  cancel(): void;
}

export const DEFAULT_COPY_RESET_MS = 2500;

export function getClipboard(
  nav: { clipboard?: unknown } | null = typeof globalThis.navigator !== "undefined"
    ? globalThis.navigator
    : null
): ClipboardLike | null {
  const candidate = nav?.clipboard;
  if (!candidate || typeof (candidate as ClipboardLike).writeText !== "function") {
    return null;
  }
  return candidate as ClipboardLike;
}

export async function writeClipboardText(
  text: string,
  clipboard: ClipboardLike | null = getClipboard()
): Promise<ClipboardWriteResult> {
  if (!clipboard || typeof clipboard.writeText !== "function") {
    return "unavailable";
  }
  try {
    await clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

export function createCopyResetTimer(
  onReset: () => void,
  delayMs = DEFAULT_COPY_RESET_MS
): CopyResetTimer {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const schedule = () => {
    cancel();
    timer = setTimeout(() => {
      timer = undefined;
      onReset();
    }, delayMs);
  };

  return { schedule, cancel };
}
