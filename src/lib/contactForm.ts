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
  message: string;
}

export type ContactFormState = "idle" | "submitting" | "success" | "error";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MAILTO_LENGTH = 1999;

export function isValidHttpsEndpoint(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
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
  const params = new URLSearchParams(search);
  const slug = params.get("project")?.trim();
  if (!slug) return null;
  if (!Object.prototype.hasOwnProperty.call(projectTitles, slug)) return null;
  return projectTitles[slug];
}

export function validateContactForm(values: ContactFormValues): ContactValidationResult {
  const invalidFields: ContactFieldName[] = [];

  if (!values.name.trim()) invalidFields.push("name");
  const email = values.email.trim();
  if (!email || !EMAIL_RE.test(email)) invalidFields.push("email");
  if (!values.topic.trim()) invalidFields.push("topic");
  if (!values.message.trim()) invalidFields.push("message");

  if (invalidFields.length === 0) {
    return { valid: true, invalidFields: [], message: "" };
  }

  if (invalidFields.length === 1) {
    const only = invalidFields[0];
    if (only === "name") {
      return { valid: false, invalidFields, message: "Please enter your name." };
    }
    if (only === "email") {
      return { valid: false, invalidFields, message: "Please enter a valid email address." };
    }
    if (only === "topic") {
      return { valid: false, invalidFields, message: "Please enter a topic." };
    }
    return { valid: false, invalidFields, message: "Please enter a message." };
  }

  if (invalidFields.includes("email") && email && !EMAIL_RE.test(email)) {
    return {
      valid: false,
      invalidFields,
      message: "Please complete the highlighted fields and enter a valid email address.",
    };
  }

  return {
    valid: false,
    invalidFields,
    message: "Please complete all required fields before sending.",
  };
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
  statusEl.append(doc.createTextNode(`${prefix} `));
  const link = doc.createElement("a");
  link.href = buildMailtoHref(email, values);
  link.textContent = email;
  link.className = "form-status-link";
  statusEl.append(link);
  statusEl.append(doc.createTextNode("."));
}

export function initContactForm(form: HTMLFormElement, options: InitContactFormOptions = {}): void {
  const doc = options.documentRef ?? form.ownerDocument ?? document;
  const fetchFn = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  const nameInput = form.querySelector<HTMLInputElement>("#contact-name");
  const emailInput = form.querySelector<HTMLInputElement>("#contact-email");
  const topicInput = form.querySelector<HTMLInputElement>("#contact-topic");
  const messageInput = form.querySelector<HTMLTextAreaElement>("#contact-message");
  const honeypotInput = form.querySelector<HTMLInputElement>('input[name="_gotcha"]');
  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const statusEl = form.querySelector<HTMLElement>("[data-form-status]");

  if (!nameInput || !emailInput || !topicInput || !messageInput || !submitButton || !statusEl) {
    return;
  }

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

  const search = options.search ?? (typeof window !== "undefined" ? window.location.search : "");
  const prefilledTopic = resolveProjectTopic(search, projectTitles);
  if (prefilledTopic) {
    topicInput.value = prefilledTopic;
    const focusMessage = () => {
      messageInput.focus({ preventScroll: true });
    };
    focusMessage();
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      if (doc.readyState !== "complete") {
        window.addEventListener("load", focusMessage, { once: true });
      }
    }
  }

  const fieldMap: Record<ContactFieldName, HTMLInputElement | HTMLTextAreaElement> = {
    name: nameInput,
    email: emailInput,
    topic: topicInput,
    message: messageInput,
  };

  for (const field of Object.values(fieldMap)) {
    field.addEventListener("input", () => {
      if (field.getAttribute("aria-invalid") === "true") {
        field.removeAttribute("aria-invalid");
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    for (const field of Object.values(fieldMap)) {
      field.removeAttribute("aria-invalid");
    }

    const values: ContactFormValues = {
      name: nameInput.value,
      email: emailInput.value,
      topic: topicInput.value,
      message: messageInput.value,
    };

    const validation = validateContactForm(values);
    if (!validation.valid) {
      for (const fieldName of validation.invalidFields) {
        fieldMap[fieldName].setAttribute("aria-invalid", "true");
      }
      fieldMap[validation.invalidFields[0]].focus();
      setStatusText(statusEl, "error", validation.message);
      return;
    }

    // Silently reject automated bot submissions that fill the honeypot field.
    if (honeypotInput && honeypotInput.value.trim() !== "") {
      form.reset();
      if (prefilledTopic) topicInput.value = prefilledTopic;
      setStatusText(statusEl, "success", "Message sent. Thank you!");
      return;
    }

    if (!isValidHttpsEndpoint(endpoint) || !fetchFn) {
      setStatusWithEmailFallback(
        statusEl,
        "Direct form delivery is temporarily unavailable. Please email",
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
      const formData = new FormData(form);
      const response = await fetchFn(endpoint, {
        method: "POST",
        body: formData,
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        setStatusWithEmailFallback(
          statusEl,
          "Could not send your message right now. Please email",
          fallbackEmail,
          values,
          doc
        );
        return;
      }

      form.reset();
      if (prefilledTopic) topicInput.value = prefilledTopic;
      setStatusText(statusEl, "success", "Message sent. Thank you!");
    } catch {
      setStatusWithEmailFallback(
        statusEl,
        "Network error while sending your message. Please email",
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
