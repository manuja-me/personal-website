import { createCopyResetTimer, getClipboard, writeClipboardText } from "../lib/clipboard.ts";

const IGNORED_LANGUAGES = new Set(["", "text", "plaintext", "txt"]);

export function initCodeCopy(root: ParentNode = document): number {
  const clipboard = getClipboard();
  if (!clipboard) {
    return 0;
  }

  const doc = "createElement" in root ? (root as Document) : (root.ownerDocument ?? document);
  const blocks = root.querySelectorAll<HTMLPreElement>(".prose pre");
  let enhancedCount = 0;

  for (const pre of blocks) {
    if (pre.getAttribute("data-code-enhanced") === "true") continue;
    const code = pre.querySelector("code");
    const parent = pre.parentNode;
    if (!code || !parent) continue;

    pre.setAttribute("data-code-enhanced", "true");

    const rawLang = (pre.getAttribute("data-language") ?? "").trim();
    const lang = IGNORED_LANGUAGES.has(rawLang.toLowerCase()) ? "" : rawLang;

    const wrapper = doc.createElement("div");
    wrapper.className = "code-block";

    const header = doc.createElement("div");
    header.className = "code-block__header";

    const langEl = doc.createElement("span");
    langEl.className = "code-block__lang";
    langEl.textContent = lang || "code";

    const button = doc.createElement("button");
    button.className = "code-block__copy";
    button.setAttribute("type", "button");
    button.setAttribute("aria-label", lang ? `Copy ${lang} code` : "Copy code");

    const label = doc.createElement("span");
    label.className = "code-block__label";
    label.textContent = "Copy";
    button.appendChild(label);

    const status = doc.createElement("span");
    status.className = "code-block__status sr-only";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    header.appendChild(langEl);
    header.appendChild(button);
    header.appendChild(status);

    parent.insertBefore(wrapper, pre);
    wrapper.appendChild(header);
    wrapper.appendChild(pre);

    const resetTimer = createCopyResetTimer(() => {
      button.classList.remove("copied");
      label.textContent = "Copy";
      status.textContent = "";
    });

    button.addEventListener("click", async () => {
      resetTimer.cancel();

      const source = code.textContent ?? "";
      const result = await writeClipboardText(source, clipboard);
      if (result === "copied") {
        button.classList.add("copied");
        label.textContent = "Copied";
        status.textContent = lang ? `Copied ${lang} code to clipboard` : "Code copied to clipboard";
      } else {
        button.classList.remove("copied");
        label.textContent = "Copy";
        status.textContent = "Unable to copy automatically. Select the code to copy it manually.";
      }

      resetTimer.schedule();
    });

    enhancedCount += 1;
  }

  return enhancedCount;
}
