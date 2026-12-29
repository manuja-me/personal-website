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
const MAX_MAILTO_LENGTH = 1999;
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

function truncateEncodedBody(rawBody: string, maxEncodedLength: number): string {
  if (maxEncodedLength <= 0) return "";
  const fullEncoded = encodeURIComponent(rawBody);
  if (fullEncoded.length <= maxEncodedLength) return fullEncoded;

  const ellipsis = "...";
  if (maxEncodedLength <= encodeURIComponent(ellipsis).length) return "";

  let low = 0;
  let high = rawBody.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = rawBody.slice(0, mid).trimEnd() + ellipsis;
    if (encodeURIComponent(candidate).length <= maxEncodedLength) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  // Avoid splitting a UTF-16 surrogate pair at the truncation boundary.
  if (low > 0 && low < rawBody.length) {
    const code = rawBody.charCodeAt(low - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      low -= 1;
    }
  }

  return encodeURIComponent(rawBody.slice(0, low).trimEnd() + ellipsis);
}

export function buildMailtoHref(email: string, values: Partial<ContactFormValues> = {}): string {
  const base = `mailto:${email.trim()}`;
  const topic = values.topic?.trim() ?? "";
  const message = values.message?.trim() ?? "";
  const name = values.name?.trim() ?? "";
  const senderEmail = values.email?.trim() ?? "";

  const bodyLines: string[] = [];
  if (message) bodyLines.push(message);

  const senderLines: string[] = [];
  if (name) senderLines.push(`Name: ${name}`);
  if (senderEmail) senderLines.push(`Email: ${senderEmail}`);
  if (senderLines.length > 0) {
    if (bodyLines.length > 0) bodyLines.push("");
    bodyLines.push(...senderLines);
  }

  const rawBody = bodyLines.join("\n");
  if (!topic && !rawBody) return base;

  const params: string[] = [];
  if (topic) {
    params.push(`subject=${encodeURIComponent(topic)}`);
  }

  if (rawBody) {
    const prefix = params.length > 0 ? `${base}?${params.join("&")}&body=` : `${base}?body=`;
    const encodedBody = truncateEncodedBody(rawBody, MAX_MAILTO_LENGTH - prefix.length);
    if (encodedBody) {
      params.push(`body=${encodedBody}`);
    }
  }

  return params.length > 0 ? `${base}?${params.join("&")}` : base;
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

export interface InitContactFormOptions {
  search?: string;
  fetchImpl?: typeof fetch;
  documentRef?: Document;
}

function setStatusText(statusEl: HTMLElement, state: ContactFormState, message: string) {
  statusEl.dataset.state = state;
  statusEl.textContent = message;
}

function setStatusWithEmailFallback(
  statusEl: HTMLElement,
  prefix: string,
  email: string,
  values: ContactFormValues,
  doc: Document
) {
  statusEl.dataset.state = "error";
  statusEl.textContent = "";
  statusEl.append(doc.createTextNode(`${prefix} Please email `));
  const link = doc.createElement("a");
  link.href = buildMailtoHref(email, values);
  link.textContent = email;
  link.className = "form-status-link";
  statusEl.append(link, doc.createTextNode("."));
}

const initializedForms = new WeakSet<HTMLFormElement>();

export function initContactForm(form: HTMLFormElement, options: InitContactFormOptions = {}): void {
  if (initializedForms.has(form)) {
    return;
  }

  const doc = options.documentRef ?? form.ownerDocument ?? document;
  const fetchFn = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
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
    setStatusText(statusEl, "success", "Message sent. Thank you!");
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
      setStatusText(statusEl, "error", validation.message);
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
        "Direct form delivery is temporarily unavailable.",
        fallbackEmail,
        values,
        doc
      );
      return;
    }

    submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    setStatusText(statusEl, "submitting", "Sending message...");

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        setStatusWithEmailFallback(
          statusEl,
          "Could not send your message right now.",
          fallbackEmail,
          values,
          doc
        );
        return;
      }

      resetWithSuccess();
    } catch {
      setStatusWithEmailFallback(
        statusEl,
        "Network error while sending your message.",
        fallbackEmail,
        values,
        doc
      );
    } finally {
      submitButton.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
}
