export interface ContactFormValues {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export type ContactFieldName = keyof ContactFormValues;

export interface ContactValidationResult {
  valid: boolean;
  invalidFields: ContactFieldName[];
  fieldErrors: Partial<Record<ContactFieldName, string>>;
  message: string;
}

export type ContactFormState = "idle" | "submitting" | "success" | "error";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID_ATTR = "aria-invalid";
const DESCRIBED_BY_ATTR = "aria-describedby";

const FIELD_LABELS: Record<ContactFieldName, string> = {
  name: "Name",
  email: "Email",
  topic: "Topic",
  message: "Message",
};

const FIELD_NAMES = Object.keys(FIELD_LABELS) as ContactFieldName[];

function formatFieldList(fields: ContactFieldName[]): string {
  const labels = fields.map((field) => FIELD_LABELS[field]);
  if (labels.length <= 2) return labels.join(" and ");
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

export function isValidHttpsEndpoint(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    return new URL(trimmed).protocol === "https:";
  } catch {
    return false;
  }
}

export function resolveProjectTopic(
  search: string,
  projectTitles: Record<string, string>
): string | null {
  if (!search) return null;
  const slug = new URLSearchParams(search).get("project")?.trim();
  if (!slug || !Object.hasOwn(projectTitles, slug)) return null;
  return projectTitles[slug];
}

export function validateContactForm(values: ContactFormValues): ContactValidationResult {
  const invalidFields: ContactFieldName[] = [];
  const fieldErrors: Partial<Record<ContactFieldName, string>> = {};
  const addError = (field: ContactFieldName, msg: string) => {
    invalidFields.push(field);
    fieldErrors[field] = msg;
  };

  if (!values.name.trim()) addError("name", "Please enter your name.");

  const email = values.email.trim();
  const hasMalformedEmail = Boolean(email) && !EMAIL_RE.test(email);
  if (!email) {
    addError("email", "Please enter your email address.");
  } else if (hasMalformedEmail) {
    addError("email", "Please enter a valid email address.");
  }

  if (!values.topic.trim()) addError("topic", "Please enter a topic.");
  if (!values.message.trim()) addError("message", "Please enter a message.");

  if (invalidFields.length === 0) {
    return { valid: true, invalidFields, fieldErrors, message: "" };
  }

  const message =
    invalidFields.length === 1
      ? (fieldErrors[invalidFields[0]] ?? "")
      : `Please fix the following fields: ${formatFieldList(invalidFields)}${
          hasMalformedEmail ? " (enter a valid email address)" : ""
        }.`;

  return { valid: false, invalidFields, fieldErrors, message };
}

export const MAX_MAILTO_BODY_LENGTH = 1800;
const MAILTO_TRUNCATION_NOTICE = "\n\n[Message truncated — use Copy message for full text]";

export function formatContactMessage(values: ContactFormValues): string {
  return [
    `Name: ${values.name.trim()}`,
    `Email: ${values.email.trim()}`,
    `Topic: ${values.topic.trim()}`,
    "",
    values.message.trim(),
  ].join("\n");
}

function truncateForMailtoBody(rawBody: string, maxEncodedLength: number): string {
  if (encodeURIComponent(rawBody).length <= maxEncodedLength) {
    return rawBody;
  }
  const suffixEncodedLen = encodeURIComponent(MAILTO_TRUNCATION_NOTICE).length;
  const budget = Math.max(0, maxEncodedLength - suffixEncodedLen);
  const chars = Array.from(rawBody);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (encodeURIComponent(chars.slice(0, mid).join("")).length <= budget) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return `${chars.slice(0, low).join("").trimEnd()}${MAILTO_TRUNCATION_NOTICE}`;
}

export function buildMailtoHref(
  email: string,
  values: ContactFormValues,
  maxEncodedBodyLength = MAX_MAILTO_BODY_LENGTH
): string {
  const recipient = email.trim();
  const subject = values.topic.trim();
  const rawBody = [
    `Name: ${values.name.trim()}`,
    `Email: ${values.email.trim()}`,
    "",
    values.message.trim(),
  ].join("\n");
  const body = truncateForMailtoBody(rawBody, maxEncodedBodyLength);
  const params: string[] = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  return params.length > 0 ? `mailto:${recipient}?${params.join("&")}` : `mailto:${recipient}`;
}

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

export interface InitContactFormOptions {
  search?: string;
  fetchImpl?: typeof fetch;
  documentRef?: Document;
  clipboard?: ClipboardLike | null;
}

const copyTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

function clearCopyTimer(recoveryEl: HTMLElement | null) {
  if (!recoveryEl) return;
  const timer = copyTimers.get(recoveryEl);
  if (timer !== undefined) {
    clearTimeout(timer);
    copyTimers.delete(recoveryEl);
  }
}

function clearRecovery(recoveryEl: HTMLElement | null) {
  clearCopyTimer(recoveryEl);
  if (!recoveryEl) return;
  recoveryEl.textContent = "";
  recoveryEl.hidden = true;
}

function setStatusText(
  statusEl: HTMLElement,
  recoveryEl: HTMLElement | null,
  state: ContactFormState,
  message: string
) {
  clearRecovery(recoveryEl);
  statusEl.dataset.state = state;
  delete statusEl.dataset.recovery;
  statusEl.textContent = message;
}

function createCopyIcon(doc: Document): SVGSVGElement | null {
  if (typeof doc.createElementNS !== "function") return null;
  const ns = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  const rect = doc.createElementNS(ns, "rect");
  rect.setAttribute("x", "9");
  rect.setAttribute("y", "9");
  rect.setAttribute("width", "13");
  rect.setAttribute("height", "13");
  rect.setAttribute("rx", "2");

  const path = doc.createElementNS(ns, "path");
  path.setAttribute("d", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1");

  svg.append(rect, path);
  return svg;
}

function setStatusWithEmailFallback(
  statusEl: HTMLElement,
  recoveryEl: HTMLElement | null,
  prefix: string,
  email: string,
  values: ContactFormValues,
  doc: Document,
  clipboard: ClipboardLike | null
) {
  clearRecovery(recoveryEl);
  statusEl.dataset.state = "error";
  delete statusEl.dataset.recovery;
  statusEl.textContent = `${prefix} Your message is still intact above.`;

  if (!recoveryEl) return;

  const actionsEl = doc.createElement("div");
  actionsEl.className = "form-recovery-actions";

  const link = doc.createElement("a");
  link.href = buildMailtoHref(email, values);
  link.className = "form-status-link";
  const linkLabel = doc.createElement("span");
  linkLabel.append(doc.createTextNode("Open pre-filled email draft"));
  const arrow = doc.createElement("span");
  arrow.setAttribute("aria-hidden", "true");
  arrow.className = "form-status-arrow";
  arrow.append(doc.createTextNode("↗"));
  link.append(linkLabel, arrow);

  const copyBtn = doc.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "form-copy-btn";
  const icon = createCopyIcon(doc);
  if (icon) copyBtn.append(icon);
  const copyLabel = doc.createElement("span");
  copyLabel.append(doc.createTextNode("Copy message"));
  copyBtn.append(copyLabel);

  const feedbackEl = doc.createElement("span");
  feedbackEl.className = "form-copy-feedback";
  feedbackEl.setAttribute("role", "status");
  feedbackEl.setAttribute("aria-live", "polite");

  const formattedMessage = formatContactMessage(values);
  copyBtn.addEventListener("click", async () => {
    clearCopyTimer(recoveryEl);
    if (!clipboard || typeof clipboard.writeText !== "function") {
      feedbackEl.textContent = "Clipboard unavailable — select your message above to copy.";
      return;
    }
    try {
      await clipboard.writeText(formattedMessage);
      copyLabel.textContent = "Copied message";
      copyBtn.setAttribute("data-copied", "true");
      feedbackEl.textContent = "Message copied to clipboard.";
      const timer = setTimeout(() => {
        copyTimers.delete(recoveryEl);
        copyLabel.textContent = "Copy message";
        copyBtn.removeAttribute("data-copied");
        feedbackEl.textContent = "";
      }, 2500);
      copyTimers.set(recoveryEl, timer);
    } catch {
      copyLabel.textContent = "Copy message";
      copyBtn.removeAttribute("data-copied");
      feedbackEl.textContent = "Could not copy automatically — select your message above.";
    }
  });

  actionsEl.append(link, copyBtn, feedbackEl);
  recoveryEl.append(actionsEl);
  recoveryEl.hidden = false;
}

const initializedForms = new WeakSet<HTMLFormElement>();

export function initContactForm(form: HTMLFormElement, options: InitContactFormOptions = {}): void {
  if (initializedForms.has(form)) {
    return;
  }

  const doc = options.documentRef ?? form.ownerDocument ?? document;
  const fetchFn = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  const clipboard =
    options.clipboard !== undefined
      ? options.clipboard
      : typeof navigator !== "undefined" && navigator.clipboard
        ? navigator.clipboard
        : null;
  const fieldMap = {} as Record<ContactFieldName, HTMLInputElement | HTMLTextAreaElement>;
  const errorMap: Partial<Record<ContactFieldName, HTMLElement | null>> = {};

  for (const name of FIELD_NAMES) {
    const field = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#contact-${name}`);
    if (!field) return;
    fieldMap[name] = field;
    errorMap[name] = form.querySelector<HTMLElement>(`[data-field-error="${name}"]`);
  }

  const honeypotInput = form.querySelector<HTMLInputElement>('input[name="_gotcha"]');
  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const statusEl = form.querySelector<HTMLElement>("[data-form-status]");
  if (!submitButton || !statusEl) return;

  let recoveryEl = form.querySelector<HTMLElement>("[data-form-recovery]");
  if (
    !recoveryEl &&
    statusEl.parentNode &&
    typeof statusEl.parentNode.insertBefore === "function" &&
    typeof doc.createElement === "function"
  ) {
    const sibling = doc.createElement("div");
    sibling.className = "form-recovery";
    sibling.setAttribute("data-form-recovery", "");
    sibling.hidden = true;
    statusEl.parentNode.insertBefore(sibling, statusEl.nextSibling ?? null);
    recoveryEl = sibling;
  }

  initializedForms.add(form);

  // Enable accessible inline validation when JS is active while preserving native HTML validation without JS.
  form.noValidate = true;

  const fallbackEmail = form.dataset.email || "contact@manuja.dev";
  const endpoint = (form.dataset.endpoint || form.getAttribute("action") || "").trim();

  let projectTitles: Record<string, string> = {};
  if (form.dataset.projects) {
    try {
      const parsed: unknown = JSON.parse(form.dataset.projects);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        projectTitles = parsed as Record<string, string>;
      }
    } catch {
      projectTitles = {};
    }
  }

  const win = typeof window !== "undefined" ? window : undefined;
  const search = options.search ?? (win ? win.location.search : "");
  const prefilledTopic = resolveProjectTopic(search, projectTitles);
  if (prefilledTopic) {
    fieldMap.topic.value = prefilledTopic;
    const focusMessage = () => fieldMap.message.focus({ preventScroll: true });
    focusMessage();
    if (win && typeof win.addEventListener === "function" && doc.readyState !== "complete") {
      win.addEventListener("load", focusMessage, { once: true });
    }
  }

  const clearFieldError = (fieldName: ContactFieldName) => {
    const field = fieldMap[fieldName];
    field.removeAttribute(INVALID_ATTR);
    field.removeAttribute(DESCRIBED_BY_ATTR);
    const errorEl = errorMap[fieldName];
    if (errorEl) {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  };

  const clearAllFieldErrors = () => {
    for (const name of FIELD_NAMES) clearFieldError(name);
  };

  const resetWithSuccess = () => {
    clearAllFieldErrors();
    form.reset();
    if (prefilledTopic) fieldMap.topic.value = prefilledTopic;
    setStatusText(statusEl, recoveryEl, "success", "Message sent. Thank you!");
  };

  for (const fieldName of FIELD_NAMES) {
    const field = fieldMap[fieldName];
    field.addEventListener("input", () => {
      if (field.getAttribute(INVALID_ATTR) === "true") {
        clearFieldError(fieldName);
      }
    });
  }

  form.addEventListener("reset", clearAllFieldErrors);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearAllFieldErrors();

    const values: ContactFormValues = {
      name: fieldMap.name.value,
      email: fieldMap.email.value,
      topic: fieldMap.topic.value,
      message: fieldMap.message.value,
    };

    const validation = validateContactForm(values);
    if (!validation.valid) {
      for (const fieldName of validation.invalidFields) {
        const field = fieldMap[fieldName];
        field.setAttribute(INVALID_ATTR, "true");
        const errorEl = errorMap[fieldName];
        if (errorEl) {
          errorEl.textContent = validation.fieldErrors[fieldName] ?? "";
          errorEl.hidden = false;
          if (errorEl.id) field.setAttribute(DESCRIBED_BY_ATTR, errorEl.id);
        }
      }
      fieldMap[validation.invalidFields[0]].focus();
      setStatusText(statusEl, recoveryEl, "error", validation.message);
      return;
    }

    // Silently reject automated bot submissions that fill the honeypot field.
    if (honeypotInput && honeypotInput.value.trim() !== "") {
      resetWithSuccess();
      return;
    }

    if (!isValidHttpsEndpoint(endpoint) || !fetchFn) {
      setStatusWithEmailFallback(
        statusEl,
        recoveryEl,
        "Direct form delivery is temporarily unavailable.",
        fallbackEmail,
        values,
        doc,
        clipboard
      );
      return;
    }

    submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    setStatusText(statusEl, recoveryEl, "submitting", "Sending message...");

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        setStatusWithEmailFallback(
          statusEl,
          recoveryEl,
          "Could not send your message right now.",
          fallbackEmail,
          values,
          doc,
          clipboard
        );
        return;
      }

      resetWithSuccess();
    } catch {
      setStatusWithEmailFallback(
        statusEl,
        recoveryEl,
        "Network error while sending your message.",
        fallbackEmail,
        values,
        doc,
        clipboard
      );
    } finally {
      submitButton.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
}
