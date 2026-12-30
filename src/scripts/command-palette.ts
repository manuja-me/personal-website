import {
  filterCommands,
  getNextActiveIndex,
  groupCommands,
  type CommandIndex,
  type CommandItem,
} from "../lib/commandPalette.ts";

export interface CommandPaletteOptions {
  doc?: Document;
  win?: Window;
  loadIndex?: () => Promise<CommandItem[]>;
}

export interface CommandPaletteOpenOptions {
  trigger?: HTMLElement | null;
}

export interface CommandPaletteController {
  open: (opts?: CommandPaletteOpenOptions) => Promise<void>;
  close: () => void;
  toggle: (opts?: CommandPaletteOpenOptions) => Promise<void>;
  isOpen: () => boolean;
  getDialog: () => HTMLDialogElement | null;
}

const DEFAULT_INDEX_URL = "/command-index.json";

async function fetchCommandIndex(win: Window): Promise<CommandItem[]> {
  const res = await win.fetch(DEFAULT_INDEX_URL, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to load command index (${res.status})`);
  }
  const data = (await res.json()) as CommandIndex;
  return Array.isArray(data.items) ? data.items : [];
}

function toggleSiteTheme(doc: Document, win: Window): "dark" | "light" {
  const root = doc.documentElement;
  const nextTheme: "dark" | "light" = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = nextTheme;
  try {
    win.localStorage?.setItem("theme", nextTheme);
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  const dark = nextTheme === "dark";
  const themeBtn = doc.querySelector<HTMLButtonElement>(".theme");
  if (themeBtn) {
    themeBtn.setAttribute("aria-pressed", String(dark));
    themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }
  doc
    .querySelector("meta[name=theme-color]")
    ?.setAttribute("content", dark ? "#141518" : "#ffffff");

  return nextTheme;
}

function isFocusableVisible(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  if (el.hidden || el.inert) return false;
  if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
  return true;
}

export function createCommandPalette(opts: CommandPaletteOptions = {}): CommandPaletteController {
  const doc = opts.doc ?? document;
  const win = opts.win ?? window;
  const loadIndex = opts.loadIndex ?? (() => fetchCommandIndex(win));

  let dialog: HTMLDialogElement | null = null;
  let input: HTMLInputElement | null = null;
  let list: HTMLDivElement | null = null;
  let emptyEl: HTMLDivElement | null = null;
  let statusEl: HTMLDivElement | null = null;
  let resultsStatusEl: HTMLDivElement | null = null;

  let cachedItems: CommandItem[] | null = null;
  let visibleItems: CommandItem[] = [];
  let optionEls: HTMLDivElement[] = [];
  let activeIndex = -1;
  let returnFocusEl: HTMLElement | null = null;
  let statusTimer: ReturnType<typeof setTimeout> | null = null;
  let resultsStatusTimer: ReturnType<typeof setTimeout> | null = null;

  const clearResultsStatus = () => {
    if (resultsStatusTimer !== null) {
      clearTimeout(resultsStatusTimer);
      resultsStatusTimer = null;
    }
    if (resultsStatusEl) {
      resultsStatusEl.textContent = "";
    }
  };

  const announceResultsStatus = (message: string, immediate = false) => {
    if (!resultsStatusEl) return;
    if (resultsStatusTimer !== null) {
      clearTimeout(resultsStatusTimer);
      resultsStatusTimer = null;
    }
    if (immediate) {
      resultsStatusEl.textContent = message;
      return;
    }
    resultsStatusTimer = setTimeout(() => {
      resultsStatusTimer = null;
      if (resultsStatusEl) {
        resultsStatusEl.textContent = message;
      }
    }, 200);
  };

  const setEmptyState = (message: string | null) => {
    if (!list || !emptyEl || !input) return;
    if (message !== null) {
      list.replaceChildren();
      list.hidden = true;
      emptyEl.textContent = message;
      emptyEl.hidden = false;
      input.setAttribute("aria-expanded", "false");
    } else {
      emptyEl.textContent = "";
      emptyEl.hidden = true;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
  };

  const clearStatus = () => {
    if (statusTimer !== null) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.removeAttribute("data-state");
    }
  };

  const announceStatus = (message: string, state: "success" | "error" = "success") => {
    if (!statusEl) return;
    if (statusTimer !== null) {
      clearTimeout(statusTimer);
    }
    statusEl.textContent = message;
    statusEl.setAttribute("data-state", state);
    statusTimer = setTimeout(() => {
      statusTimer = null;
      if (statusEl) {
        statusEl.textContent = "";
        statusEl.removeAttribute("data-state");
      }
    }, 4000);
  };

  const setActiveIndex = (next: number, scroll = false) => {
    if (!input) return;
    if (visibleItems.length === 0) {
      activeIndex = -1;
      input.removeAttribute("aria-activedescendant");
      return;
    }
    activeIndex = Math.max(0, Math.min(next, visibleItems.length - 1));
    optionEls.forEach((optEl, idx) => {
      const selected = idx === activeIndex;
      optEl.setAttribute("aria-selected", String(selected));
      optEl.classList.toggle("is-active", selected);
    });
    const activeEl = optionEls[activeIndex];
    if (activeEl) {
      input.setAttribute("aria-activedescendant", activeEl.id);
      if (scroll && typeof activeEl.scrollIntoView === "function") {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  };

  const restoreFocus = () => {
    const candidate = returnFocusEl;
    returnFocusEl = null;
    if (isFocusableVisible(candidate)) {
      candidate.focus();
      return;
    }
    const fallback =
      doc.querySelector<HTMLElement>("[data-command-trigger]") ??
      doc.querySelector<HTMLElement>(".nav__toggle");
    if (isFocusableVisible(fallback)) {
      fallback.focus();
    }
  };

  const close = () => {
    if (!dialog || !dialog.open) return;
    dialog.close();
  };

  const executeItem = async (item: CommandItem) => {
    if (item.action === "toggle-theme") {
      const nextTheme = toggleSiteTheme(doc, win);
      announceStatus(`Switched to ${nextTheme} mode`, "success");
      return;
    }

    if (item.action === "copy-email") {
      const email = item.value ?? "contact@manuja.dev";
      try {
        const clipboard = win.navigator?.clipboard;
        if (!clipboard || typeof clipboard.writeText !== "function") {
          throw new Error("Clipboard unavailable");
        }
        await clipboard.writeText(email);
        announceStatus(`Copied ${email} to clipboard`, "success");
      } catch {
        announceStatus(`Could not copy automatically. Email: ${email}`, "error");
      }
      return;
    }

    if (item.action === "copy-url") {
      const url = win.location?.href ?? "";
      try {
        const clipboard = win.navigator?.clipboard;
        if (!clipboard || typeof clipboard.writeText !== "function") {
          throw new Error("Clipboard unavailable");
        }
        await clipboard.writeText(url);
        announceStatus("Copied current page URL to clipboard", "success");
      } catch {
        announceStatus("Could not copy automatically. Copy the URL from the address bar.", "error");
      }
      return;
    }

    if (item.href) {
      const href = item.href;
      close();
      if (item.external) {
        win.open(href, "_blank", "noopener,noreferrer");
        return;
      }
      if (href.startsWith("#") && href.length > 1) {
        const target = doc.getElementById(href.slice(1));
        if (target) {
          if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
          target.focus();
          if (typeof target.scrollIntoView === "function") {
            target.scrollIntoView({ behavior: "auto" });
          }
          return;
        }
      }
      win.location.assign(href);
    }
  };

  const renderList = (query: string) => {
    if (!list) return;
    const listEl = list;
    listEl.replaceChildren();
    optionEls = [];

    const source = cachedItems ?? [];
    const filtered = filterCommands(source, query);
    const groups = groupCommands(filtered);
    visibleItems = [];

    if (groups.length === 0) {
      const emptyMessage = query.trim()
        ? `No commands match "${query.trim()}".`
        : "No commands available.";
      setEmptyState(emptyMessage);
      setActiveIndex(-1);
      announceResultsStatus(emptyMessage);
      return;
    }

    setEmptyState(null);

    let flatIdx = 0;
    groups.forEach((group, groupIdx) => {
      const groupEl = doc.createElement("div");
      groupEl.className = "cmd-group";
      groupEl.setAttribute("role", "group");
      const labelId = `cmd-group-${groupIdx}`;
      groupEl.setAttribute("aria-labelledby", labelId);

      const heading = doc.createElement("div");
      heading.id = labelId;
      heading.className = "cmd-group-label";
      heading.setAttribute("role", "presentation");
      heading.textContent = group.category;
      groupEl.append(heading);

      for (const item of group.items) {
        const idx = flatIdx++;
        visibleItems.push(item);

        const option = doc.createElement("div");
        option.id = `cmd-opt-${idx}`;
        option.className = "cmd-option";
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");

        const main = doc.createElement("span");
        main.className = "cmd-option__main";

        const title = doc.createElement("span");
        title.className = "cmd-option__title";
        title.textContent = item.title;
        main.append(title);

        if (item.subtitle) {
          const subtitle = doc.createElement("span");
          subtitle.className = "cmd-option__sub";
          subtitle.textContent = item.subtitle;
          main.append(subtitle);
        }

        option.append(main);

        if (item.external) {
          const badge = doc.createElement("span");
          badge.className = "cmd-option__meta";
          badge.setAttribute("aria-hidden", "true");
          badge.textContent = "↗";
          option.append(badge);
        }

        option.addEventListener("pointerenter", () => {
          setActiveIndex(idx, false);
        });
        option.addEventListener("click", () => {
          void executeItem(item);
        });

        optionEls.push(option);
        groupEl.append(option);
      }

      listEl.append(groupEl);
    });

    setActiveIndex(0, false);
    const count = visibleItems.length;
    announceResultsStatus(`${count} ${count === 1 ? "command" : "commands"} available`);
  };

  const ensureDialog = (): HTMLDialogElement => {
    if (dialog) return dialog;

    dialog = doc.createElement("dialog");
    dialog.className = "cmd-dialog";
    dialog.setAttribute("aria-label", "Command palette");

    const panel = doc.createElement("div");
    panel.className = "cmd-panel";

    const header = doc.createElement("div");
    header.className = "cmd-header";

    const label = doc.createElement("label");
    label.className = "sr-only";
    label.setAttribute("for", "cmd-search");
    label.textContent = "Search pages, projects, writing, and actions";

    input = doc.createElement("input");
    input.id = "cmd-search";
    input.type = "search";
    input.className = "cmd-input";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", "cmd-listbox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("placeholder", "Jump to page, project, article, or action...");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "cmd-close";
    closeBtn.setAttribute("aria-label", "Esc, close command palette");
    closeBtn.textContent = "Esc";
    closeBtn.addEventListener("click", () => close());

    header.append(label, input, closeBtn);

    const body = doc.createElement("div");
    body.className = "cmd-body";

    list = doc.createElement("div");
    list.id = "cmd-listbox";
    list.className = "cmd-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Commands");
    list.hidden = true;

    emptyEl = doc.createElement("div");
    emptyEl.className = "cmd-empty";
    emptyEl.hidden = true;

    body.append(list, emptyEl);

    const footer = doc.createElement("div");
    footer.className = "cmd-footer";

    statusEl = doc.createElement("div");
    statusEl.className = "cmd-status";
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");

    const hints = doc.createElement("div");
    hints.className = "cmd-hints";
    hints.setAttribute("aria-hidden", "true");
    hints.textContent = "↑↓ Navigate · ↵ Select · Esc Close";

    footer.append(statusEl, hints);

    resultsStatusEl = doc.createElement("div");
    resultsStatusEl.className = "cmd-results-status sr-only";
    resultsStatusEl.setAttribute("role", "status");
    resultsStatusEl.setAttribute("aria-live", "polite");
    resultsStatusEl.setAttribute("aria-atomic", "true");

    panel.append(header, body, footer, resultsStatusEl);
    dialog.append(panel);
    doc.body.append(dialog);

    input.addEventListener("input", () => {
      renderList(input?.value ?? "");
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        const next = getNextActiveIndex(activeIndex, visibleItems.length, e.key);
        setActiveIndex(next, true);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Enter") {
        const current = visibleItems[activeIndex];
        if (!current) return;
        e.preventDefault();
        void executeItem(current);
      }
    });

    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) {
        close();
      }
    });

    dialog.addEventListener("close", () => {
      clearStatus();
      clearResultsStatus();
      restoreFocus();
    });

    return dialog;
  };

  const open = async (openOpts: CommandPaletteOpenOptions = {}) => {
    const dlg = ensureDialog();
    if (dlg.open) return;

    returnFocusEl = openOpts.trigger ?? (doc.activeElement as HTMLElement | null);
    clearStatus();
    clearResultsStatus();

    if (input) {
      input.value = "";
    }

    if (cachedItems === null) {
      visibleItems = [];
      optionEls = [];
      setEmptyState("Loading commands...");
      setActiveIndex(-1);
      announceResultsStatus("Loading commands...", true);
      dlg.showModal();
      input?.focus();

      try {
        cachedItems = await loadIndex();
      } catch {
        cachedItems = [];
        announceStatus("Could not load command index.", "error");
      }

      if (dlg.open) {
        renderList(input?.value ?? "");
      }
      return;
    }

    renderList("");
    dlg.showModal();
    input?.focus();
  };

  const toggle = async (openOpts: CommandPaletteOpenOptions = {}) => {
    if (dialog?.open) {
      close();
      return;
    }
    await open(openOpts);
  };

  return {
    open,
    close,
    toggle,
    isOpen: () => Boolean(dialog?.open),
    getDialog: () => dialog,
  };
}

let singleton: CommandPaletteController | null = null;

function getPalette(): CommandPaletteController {
  if (!singleton) {
    singleton = createCommandPalette();
  }
  return singleton;
}

export function openCommandPalette(opts?: CommandPaletteOpenOptions): Promise<void> {
  return getPalette().open(opts);
}

export function toggleCommandPalette(opts?: CommandPaletteOpenOptions): Promise<void> {
  return getPalette().toggle(opts);
}
