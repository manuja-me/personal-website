import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildMailtoHref,
  initContactForm,
  isValidHttpsEndpoint,
  resolveProjectTopic,
  validateContactForm,
} from "../src/lib/contactForm.ts";
import { distDir, readDist } from "./helpers/dist.mjs";

const DEFAULT_CONTACT_FORM_ORIGIN = "https://formspree.io";

function resolveExpectedContactOrigin(endpoint = process.env.PUBLIC_CONTACT_FORM_ENDPOINT) {
  const trimmed = (endpoint ?? "").trim();
  if (!trimmed) return DEFAULT_CONTACT_FORM_ORIGIN;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall back to default origin if env var is malformed
  }
  return DEFAULT_CONTACT_FORM_ORIGIN;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function makeField(initialValue = "") {
  const attrs = new Map();
  const listeners = new Map();
  let focused = 0;
  let lastFocusArgs = null;
  return {
    value: initialValue,
    attrs,
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type) {
      for (const fn of listeners.get(type) ?? []) fn();
    },
    focus(opts) {
      focused += 1;
      lastFocusArgs = opts ?? null;
    },
    get focused() {
      return focused;
    },
    get lastFocusArgs() {
      return lastFocusArgs;
    },
  };
}

function makeFakeDoc() {
  return {
    createTextNode(text) {
      return { type: "text", text };
    },
    createElement(tag) {
      return { type: "element", tag, href: "", textContent: "", className: "" };
    },
  };
}

function makeErrorElement(id) {
  return {
    id,
    hidden: true,
    textContent: "",
  };
}

function makeFakeForm({
  endpoint = "https://formspree.io/f/testform",
  email = "contact@manuja.dev",
  projects = { "g-helper-linux": "G-Helper Linux", apex: "Apex Coding Agent" },
  includeErrorElements = true,
} = {}) {
  const name = makeField();
  const emailField = makeField();
  const topic = makeField();
  const message = makeField();
  const gotcha = makeField();
  const nameError = includeErrorElements ? makeErrorElement("contact-name-error") : null;
  const emailError = includeErrorElements ? makeErrorElement("contact-email-error") : null;
  const topicError = includeErrorElements ? makeErrorElement("contact-topic-error") : null;
  const messageError = includeErrorElements ? makeErrorElement("contact-message-error") : null;
  const submitBtn = { disabled: false };
  const statusEl = {
    dataset: {},
    nodes: [],
    _text: "",
    get textContent() {
      return this._text;
    },
    set textContent(v) {
      this._text = String(v);
      this.nodes = [];
    },
    append(...items) {
      this.nodes.push(...items);
      for (const item of items) {
        this._text += item.type === "text" ? item.text : item.textContent;
      }
    },
  };

  const attrs = new Map();
  if (endpoint) attrs.set("action", endpoint);
  const listeners = new Map();
  let resetCount = 0;

  const dataset = {
    email,
    endpoint,
  };
  if (projects !== null) {
    dataset.projects = JSON.stringify(projects);
  }

  const form = {
    noValidate: false,
    dataset,
    ownerDocument: makeFakeDoc(),
    getAttribute(attr) {
      return attrs.get(attr) ?? null;
    },
    setAttribute(attr, val) {
      attrs.set(attr, String(val));
    },
    removeAttribute(attr) {
      attrs.delete(attr);
    },
    querySelector(sel) {
      if (sel === "#contact-name") return name;
      if (sel === "#contact-email") return emailField;
      if (sel === "#contact-topic") return topic;
      if (sel === "#contact-message") return message;
      if (sel === '[data-field-error="name"]') return nameError;
      if (sel === '[data-field-error="email"]') return emailError;
      if (sel === '[data-field-error="topic"]') return topicError;
      if (sel === '[data-field-error="message"]') return messageError;
      if (sel === 'input[name="_gotcha"]') return gotcha;
      if (sel === 'button[type="submit"]') return submitBtn;
      if (sel === "[data-form-status]") return statusEl;
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    reset() {
      resetCount += 1;
      name.value = "";
      emailField.value = "";
      topic.value = "";
      message.value = "";
      gotcha.value = "";
      for (const fn of listeners.get("reset") ?? []) {
        fn();
      }
    },
    async submit() {
      let prevented = false;
      const event = {
        preventDefault() {
          prevented = true;
        },
      };
      for (const fn of listeners.get("submit") ?? []) {
        await fn(event);
      }
      return { prevented };
    },
    get resetCount() {
      return resetCount;
    },
  };

  return {
    form,
    name,
    emailField,
    topic,
    message,
    nameError,
    emailError,
    topicError,
    messageError,
    gotcha,
    submitBtn,
    statusEl,
  };
}

describe("contactForm.ts unit tests", () => {
  it("validates HTTPS endpoints strictly", () => {
    assert.equal(isValidHttpsEndpoint("https://formspree.io/f/abc123"), true);
    assert.equal(isValidHttpsEndpoint("https://api.web3forms.com/submit"), true);
    assert.equal(isValidHttpsEndpoint("http://formspree.io/f/abc123"), false);
    assert.equal(isValidHttpsEndpoint("javascript:alert(1)"), false);
    assert.equal(isValidHttpsEndpoint(""), false);
  });

  it("resolves only known project slugs and rejects unknown or prototype keys", () => {
    const map = {
      "g-helper-linux": "G-Helper Linux",
      apex: "Apex Coding Agent",
    };
    assert.equal(resolveProjectTopic("?project=g-helper-linux", map), "G-Helper Linux");
    assert.equal(resolveProjectTopic("?foo=1&project=apex", map), "Apex Coding Agent");
    assert.equal(resolveProjectTopic("?project=unknown", map), null);
    assert.equal(resolveProjectTopic("?project=<script>alert(1)</script>", map), null);
    assert.equal(resolveProjectTopic("?project=constructor", map), null);
    assert.equal(resolveProjectTopic("?project=__proto__", map), null);
    assert.equal(resolveProjectTopic("", map), null);
  });

  it("builds bare and prefilled mailto URLs with %20 encoding and length capping", () => {
    assert.equal(buildMailtoHref("contact@manuja.dev"), "mailto:contact@manuja.dev");
    assert.equal(
      buildMailtoHref("contact@manuja.dev", { name: "   ", email: "", topic: " ", message: "\n" }),
      "mailto:contact@manuja.dev"
    );

    const prefilled = buildMailtoHref("contact@manuja.dev", {
      name: "Jane Doe",
      email: "jane@example.com",
      topic: "Project inquiry",
      message: "Hello from Jane!\nLet's discuss Apex.",
    });
    assert.ok(prefilled.startsWith("mailto:contact@manuja.dev?"));
    assert.ok(!prefilled.includes("+"), "should encode spaces as %20 rather than +");
    assert.ok(prefilled.includes("subject=Project%20inquiry"));
    assert.ok(
      prefilled.includes(
        `body=${encodeURIComponent("Hello from Jane!\nLet's discuss Apex.\n\nName: Jane Doe\nEmail: jane@example.com")}`
      )
    );

    const topicOnly = buildMailtoHref("contact@manuja.dev", { topic: "G-Helper Linux" });
    assert.equal(topicOnly, "mailto:contact@manuja.dev?subject=G-Helper%20Linux");

    const longMessage = "Interested in collaborating on Linux tooling. ".repeat(80);
    const capped = buildMailtoHref("contact@manuja.dev", {
      name: "Jane Doe",
      email: "jane@example.com",
      topic: "Long inquiry",
      message: longMessage,
    });
    assert.ok(capped.length < 2000, `expected mailto URL < 2000 chars, got ${capped.length}`);
    assert.ok(capped.endsWith("..."), "expected truncated body to end with ellipsis");
    assert.doesNotThrow(() => decodeURIComponent(capped));
  });

  it("validates required fields and email syntax", () => {
    const validResult = validateContactForm({
      name: "Jane",
      email: "jane@example.com",
      topic: "Hiring",
      message: "Let's chat about a role.",
    });
    assert.equal(validResult.valid, true);
    assert.deepEqual(validResult.invalidFields, []);
    assert.deepEqual(validResult.fieldErrors, {});

    const missingName = validateContactForm({
      name: "   ",
      email: "jane@example.com",
      topic: "Hiring",
      message: "Hello",
    });
    assert.equal(missingName.valid, false);
    assert.deepEqual(missingName.invalidFields, ["name"]);
    assert.equal(missingName.fieldErrors.name, "Please enter your name.");

    const missingEmail = validateContactForm({
      name: "Jane",
      email: "   ",
      topic: "Hiring",
      message: "Hello",
    });
    assert.equal(missingEmail.valid, false);
    assert.deepEqual(missingEmail.invalidFields, ["email"]);
    assert.equal(missingEmail.fieldErrors.email, "Please enter your email address.");
    assert.equal(missingEmail.message, "Please enter your email address.");

    const badEmail = validateContactForm({
      name: "Jane",
      email: "not-an-email",
      topic: "Hiring",
      message: "Hello",
    });
    assert.equal(badEmail.valid, false);
    assert.deepEqual(badEmail.invalidFields, ["email"]);
    assert.equal(badEmail.fieldErrors.email, "Please enter a valid email address.");
    assert.match(badEmail.message, /valid email/i);

    const allMissing = validateContactForm({
      name: "",
      email: "",
      topic: "",
      message: "",
    });
    assert.equal(allMissing.valid, false);
    assert.deepEqual(allMissing.invalidFields, ["name", "email", "topic", "message"]);
    assert.deepEqual(allMissing.fieldErrors, {
      name: "Please enter your name.",
      email: "Please enter your email address.",
      topic: "Please enter a topic.",
      message: "Please enter a message.",
    });
    assert.match(allMissing.message, /Name, Email, Topic, and Message/);
    assert.doesNotMatch(allMissing.message, /highlighted/i);

    const mixedInvalid = validateContactForm({
      name: "",
      email: "not-an-email",
      topic: "Hiring",
      message: "Hello",
    });
    assert.equal(mixedInvalid.valid, false);
    assert.deepEqual(mixedInvalid.invalidFields, ["name", "email"]);
    assert.equal(mixedInvalid.fieldErrors.name, "Please enter your name.");
    assert.equal(mixedInvalid.fieldErrors.email, "Please enter a valid email address.");
    assert.match(mixedInvalid.message, /Name and Email/);
    assert.match(mixedInvalid.message, /valid email/i);
    assert.doesNotMatch(mixedInvalid.message, /highlighted/i);
  });

  it("pre-fills Topic from ?project=<slug> and focuses Message input without disrupting scroll", () => {
    const { form, topic, message } = makeFakeForm();
    initContactForm(form, {
      search: "?project=g-helper-linux",
      documentRef: form.ownerDocument,
      fetchImpl: async () => ({ ok: true }),
    });

    assert.equal(form.noValidate, true);
    assert.equal(topic.value, "G-Helper Linux");
    assert.equal(message.focused, 1);
    assert.deepEqual(message.lastFocusArgs, { preventScroll: true });
  });

  it("shows accessible validation errors and prevents network request on invalid submit", async () => {
    let fetchCalls = 0;
    const {
      form,
      name,
      emailField,
      topic,
      message,
      nameError,
      emailError,
      topicError,
      messageError,
      statusEl,
    } = makeFakeForm();
    initContactForm(form, {
      search: "",
      documentRef: form.ownerDocument,
      fetchImpl: async () => {
        fetchCalls += 1;
        return { ok: true };
      },
    });

    // Empty submit sets inline errors and aria-describedby for all four fields
    const emptySubmit = await form.submit();
    assert.equal(emptySubmit.prevented, true);
    assert.equal(fetchCalls, 0);
    assert.equal(name.getAttribute("aria-invalid"), "true");
    assert.equal(name.getAttribute("aria-describedby"), "contact-name-error");
    assert.equal(nameError.hidden, false);
    assert.equal(nameError.textContent, "Please enter your name.");
    assert.equal(emailField.getAttribute("aria-invalid"), "true");
    assert.equal(emailField.getAttribute("aria-describedby"), "contact-email-error");
    assert.equal(emailError.hidden, false);
    assert.equal(emailError.textContent, "Please enter your email address.");
    assert.equal(topic.getAttribute("aria-invalid"), "true");
    assert.equal(topic.getAttribute("aria-describedby"), "contact-topic-error");
    assert.equal(topicError.hidden, false);
    assert.equal(message.getAttribute("aria-invalid"), "true");
    assert.equal(message.getAttribute("aria-describedby"), "contact-message-error");
    assert.equal(messageError.hidden, false);
    assert.equal(name.focused, 1);
    assert.equal(statusEl.dataset.state, "error");
    assert.match(statusEl.textContent, /Name, Email, Topic, and Message/);

    // Typing into one field clears only that field's error and aria-describedby
    name.value = "Jane";
    name.dispatch("input");
    assert.equal(name.getAttribute("aria-invalid"), null);
    assert.equal(name.getAttribute("aria-describedby"), null);
    assert.equal(nameError.hidden, true);
    assert.equal(nameError.textContent, "");
    assert.equal(emailField.getAttribute("aria-invalid"), "true");
    assert.equal(emailError.hidden, false);

    // Single invalid field (malformed email)
    emailField.value = "invalid";
    topic.value = "Project";
    message.value = "Hello";

    const { prevented } = await form.submit();
    assert.equal(prevented, true);
    assert.equal(fetchCalls, 0);
    assert.equal(emailField.getAttribute("aria-invalid"), "true");
    assert.equal(emailField.getAttribute("aria-describedby"), "contact-email-error");
    assert.equal(emailError.hidden, false);
    assert.match(emailError.textContent, /valid email/i);
    assert.equal(topic.getAttribute("aria-invalid"), null);
    assert.equal(topicError.hidden, true);
    assert.equal(message.getAttribute("aria-invalid"), null);
    assert.equal(messageError.hidden, true);
    assert.equal(emailField.focused, 1);
    assert.equal(statusEl.dataset.state, "error");
    assert.match(statusEl.textContent, /valid email/i);

    emailField.dispatch("input");
    assert.equal(emailField.getAttribute("aria-invalid"), null);
    assert.equal(emailField.getAttribute("aria-describedby"), null);
    assert.equal(emailError.hidden, true);
    assert.equal(emailError.textContent, "");

    // Valid submit after fixing email clears all error states and submits
    const origFormData = globalThis.FormData;
    globalThis.FormData = class FakeFormData {
      constructor(f) {
        this.form = f;
      }
    };
    try {
      emailField.value = "jane@example.com";
      await form.submit();
      assert.equal(fetchCalls, 1);
      assert.equal(emailField.getAttribute("aria-invalid"), null);
      assert.equal(emailField.getAttribute("aria-describedby"), null);
      assert.equal(emailError.hidden, true);
      assert.equal(statusEl.dataset.state, "success");
    } finally {
      globalThis.FormData = origFormData;
    }
  });

  it("handles missing inline error elements gracefully without throwing", async () => {
    const { form, emailField, statusEl } = makeFakeForm({ includeErrorElements: false });
    initContactForm(form, {
      search: "",
      documentRef: form.ownerDocument,
      fetchImpl: async () => ({ ok: true }),
    });

    await form.submit();
    assert.equal(emailField.getAttribute("aria-invalid"), "true");
    assert.equal(emailField.getAttribute("aria-describedby"), null);
    assert.equal(statusEl.dataset.state, "error");
    emailField.dispatch("input");
    assert.equal(emailField.getAttribute("aria-invalid"), null);
  });

  it("silently rejects honeypot submissions without calling fetch", async () => {
    let fetchCalls = 0;
    const { form, name, emailField, topic, message, gotcha, statusEl } = makeFakeForm();
    initContactForm(form, {
      search: "",
      documentRef: form.ownerDocument,
      fetchImpl: async () => {
        fetchCalls += 1;
        return { ok: true };
      },
    });

    name.value = "Bot";
    emailField.value = "bot@spam.example";
    topic.value = "Spam";
    message.value = "Buy now";
    gotcha.value = "https://spam.example";

    await form.submit();
    assert.equal(fetchCalls, 0);
    assert.equal(statusEl.dataset.state, "success");
    assert.equal(form.resetCount, 1);
  });

  it("submits valid form data and displays fallback email link on network failure", async () => {
    const origFormData = globalThis.FormData;
    globalThis.FormData = class FakeFormData {
      constructor(f) {
        this.form = f;
      }
    };

    try {
      let capturedUrl = "";
      let capturedInit = null;
      const { form, name, emailField, topic, message, submitBtn, statusEl } = makeFakeForm();

      initContactForm(form, {
        search: "?project=apex",
        documentRef: form.ownerDocument,
        fetchImpl: async (url, init) => {
          capturedUrl = String(url);
          capturedInit = init;
          return { ok: true };
        },
      });

      name.value = "Jane";
      emailField.value = "jane@example.com";
      message.value = "Interested in Apex Coding Agent.";

      await form.submit();
      assert.equal(capturedUrl, "https://formspree.io/f/testform");
      assert.equal(capturedInit.method, "POST");
      assert.equal(capturedInit.headers.Accept, "application/json");
      assert.equal(statusEl.dataset.state, "success");
      assert.equal(submitBtn.disabled, false);
      assert.equal(topic.value, "Apex Coding Agent");

      // Network failure case
      const failing = makeFakeForm();
      initContactForm(failing.form, {
        search: "",
        documentRef: failing.form.ownerDocument,
        fetchImpl: async () => {
          throw new Error("offline");
        },
      });
      failing.name.value = "Jane";
      failing.emailField.value = "jane@example.com";
      failing.topic.value = "Inquiry";
      failing.message.value = "Hello there";

      await failing.form.submit();
      assert.equal(failing.statusEl.dataset.state, "error");
      assert.match(failing.statusEl.textContent, /contact@manuja\.dev/);
      const networkMailto = failing.statusEl.nodes.find((n) => n.tag === "a");
      assert.ok(networkMailto, "expected fallback mailto anchor on network error");
      assert.equal(
        networkMailto.href,
        buildMailtoHref("contact@manuja.dev", {
          name: "Jane",
          email: "jane@example.com",
          topic: "Inquiry",
          message: "Hello there",
        })
      );

      // HTTP error response case
      const httpError = makeFakeForm();
      initContactForm(httpError.form, {
        search: "",
        documentRef: httpError.form.ownerDocument,
        fetchImpl: async () => ({ ok: false, status: 500 }),
      });
      httpError.name.value = "Alex";
      httpError.emailField.value = "alex@example.com";
      httpError.topic.value = "G-Helper Linux";
      httpError.message.value = "Question about fan curves.";

      await httpError.form.submit();
      assert.equal(httpError.statusEl.dataset.state, "error");
      assert.match(httpError.statusEl.textContent, /contact@manuja\.dev/);
      const httpMailto = httpError.statusEl.nodes.find((n) => n.tag === "a");
      assert.ok(httpMailto, "expected fallback mailto anchor on HTTP error");
      assert.equal(
        httpMailto.href,
        buildMailtoHref("contact@manuja.dev", {
          name: "Alex",
          email: "alex@example.com",
          topic: "G-Helper Linux",
          message: "Question about fan curves.",
        })
      );

      // Unconfigured endpoint case
      const unconfigured = makeFakeForm({ endpoint: "" });
      unconfigured.form.setAttribute("action", "#contact");
      initContactForm(unconfigured.form, {
        search: "",
        documentRef: unconfigured.form.ownerDocument,
        fetchImpl: async () => {
          throw new Error("should not call fetch without valid endpoint");
        },
      });
      unconfigured.name.value = "Sam";
      unconfigured.emailField.value = "sam@example.com";
      unconfigured.topic.value = "Role inquiry";
      unconfigured.message.value = "Would love to connect.";

      await unconfigured.form.submit();
      assert.equal(unconfigured.statusEl.dataset.state, "error");
      assert.match(unconfigured.statusEl.textContent, /contact@manuja\.dev/);
      const unconfiguredMailto = unconfigured.statusEl.nodes.find((n) => n.tag === "a");
      assert.ok(
        unconfiguredMailto,
        "expected fallback mailto anchor when endpoint is unconfigured"
      );
      assert.equal(
        unconfiguredMailto.href,
        buildMailtoHref("contact@manuja.dev", {
          name: "Sam",
          email: "sam@example.com",
          topic: "Role inquiry",
          message: "Would love to connect.",
        })
      );
    } finally {
      globalThis.FormData = origFormData;
    }
  });

  it("works when data-projects is absent and ignores duplicate initContactForm calls", async () => {
    const origFormData = globalThis.FormData;
    globalThis.FormData = class FakeFormData {
      constructor(f) {
        this.form = f;
      }
    };

    try {
      let fetchCalls = 0;
      const { form, name, emailField, topic, message, statusEl } = makeFakeForm({
        projects: null,
      });

      assert.equal("projects" in form.dataset, false);

      const opts = {
        search: "?project=apex",
        documentRef: form.ownerDocument,
        fetchImpl: async () => {
          fetchCalls += 1;
          return { ok: true };
        },
      };

      initContactForm(form, opts);
      initContactForm(form, opts);

      assert.equal(form.noValidate, true);
      assert.equal(topic.value, "");
      assert.equal(message.focused, 0);

      name.value = "Jane";
      emailField.value = "jane@example.com";
      topic.value = "General inquiry";
      message.value = "Hello there!";

      await form.submit();
      assert.equal(
        fetchCalls,
        1,
        "duplicate initContactForm calls must not bind duplicate submit listeners"
      );
      assert.equal(statusEl.dataset.state, "success");
    } finally {
      globalThis.FormData = origFormData;
    }
  });
});

describe("Contact form & hero availability built HTML/CSP contract (dist/)", () => {
  it("renders inline contact form fields, honeypot, status region, and direct email fallback", () => {
    for (const rel of ["index.html", "projects/g-helper-linux/index.html"]) {
      const html = readDist(rel);
      assert.match(html, /<form\b[^>]*id="contact-form"/i, `${rel}: missing #contact-form`);
      assert.match(html, /id="contact-name"[^>]*name="name"/i, `${rel}: missing Name input`);
      assert.match(
        html,
        /<p\b[^>]*id="contact-name-error"[^>]*data-field-error="name"[^>]*\bhidden\b/i,
        `${rel}: missing Name inline error element`
      );
      assert.match(html, /id="contact-email"[^>]*name="email"/i, `${rel}: missing Email input`);
      assert.match(
        html,
        /<p\b[^>]*id="contact-email-error"[^>]*data-field-error="email"[^>]*\bhidden\b/i,
        `${rel}: missing Email inline error element`
      );
      assert.match(html, /id="contact-topic"[^>]*name="topic"/i, `${rel}: missing Topic input`);
      assert.match(
        html,
        /<p\b[^>]*id="contact-topic-error"[^>]*data-field-error="topic"[^>]*\bhidden\b/i,
        `${rel}: missing Topic inline error element`
      );
      assert.match(
        html,
        /<textarea\b[^>]*id="contact-message"[^>]*name="message"/i,
        `${rel}: missing Message textarea`
      );
      assert.match(
        html,
        /<p\b[^>]*id="contact-message-error"[^>]*data-field-error="message"[^>]*\bhidden\b/i,
        `${rel}: missing Message inline error element`
      );
      assert.match(html, /name="_gotcha"/i, `${rel}: missing honeypot input`);
      assert.match(html, /aria-live="polite"/i, `${rel}: missing aria-live="polite" status region`);
      assert.match(
        html,
        /href="mailto:contact@manuja\.dev"/i,
        `${rel}: missing direct mailto link`
      );
      assert.match(html, /data-email="contact@manuja\.dev"/i, `${rel}: missing copy email button`);

      const configuredEndpoint = (process.env.PUBLIC_CONTACT_FORM_ENDPOINT ?? "").trim();
      const formTagMatch = html.match(/<form\b[^>]*id="contact-form"[^>]*>/i);
      assert.ok(formTagMatch, `${rel}: missing #contact-form opening tag`);
      if (isValidHttpsEndpoint(configuredEndpoint)) {
        assert.match(formTagMatch[0], /\bmethod="POST"/i, `${rel}: expected POST when configured`);
        assert.match(
          formTagMatch[0],
          new RegExp(`\\baction="${escapeRegExp(configuredEndpoint)}"`, "i"),
          `${rel}: expected configured action URL`
        );
        assert.match(
          formTagMatch[0],
          new RegExp(`\\bdata-endpoint="${escapeRegExp(configuredEndpoint)}"`, "i"),
          `${rel}: expected configured data-endpoint`
        );
      } else {
        assert.match(formTagMatch[0], /\bmethod="GET"/i, `${rel}: expected GET when unconfigured`);
        assert.match(
          formTagMatch[0],
          /\baction="#contact"/i,
          `${rel}: expected #contact action when unconfigured`
        );
        assert.doesNotMatch(
          formTagMatch[0],
          /\bdata-endpoint=/i,
          `${rel}: unexpected data-endpoint when unconfigured`
        );
      }
    }
  });

  it("links hero Available for work kicker to #contact", () => {
    const html = readDist("index.html");
    assert.match(
      html,
      /<a\b[^>]*class="hero__kicker"[^>]*href="#contact"[^>]*>[\s\S]*?Available for work[\s\S]*?<\/a>/i,
      "index.html should render Available for work as an anchor link to #contact"
    );
  });

  it("allows exact static form endpoint origin in connect-src and form-action CSP directives", () => {
    const expectedOrigin = resolveExpectedContactOrigin();
    const escapedOrigin = escapeRegExp(expectedOrigin);
    const connectSrcRe = new RegExp(`connect-src[^;]*\\b${escapedOrigin}(?=[\\s;]|$)`);
    const formActionRe = new RegExp(`form-action\\s+'self'\\s+${escapedOrigin}(?:\\s*;|$)`);

    const indexHtml = readDist("index.html");
    const metaMatch = indexHtml.match(
      /<meta\b[^>]*\bhttp-equiv=["']Content-Security-Policy["'][^>]*\bcontent="([^"]+)"/i
    );
    assert.ok(metaMatch, "index.html missing CSP meta tag");
    const csp = metaMatch[1];
    assert.match(csp, connectSrcRe);
    assert.match(csp, formActionRe);

    const headers = readDist("_headers");
    assert.match(headers, connectSrcRe);
    assert.match(headers, formActionRe);
  });

  it("omits data-projects and inlined contactForm.ts from dist/index.html, emits a lazy chunk in dist/_astro/, and scopes data-projects to private project pages", () => {
    const indexHtml = readDist("index.html");
    assert.doesNotMatch(
      indexHtml,
      /\bdata-projects=/i,
      "dist/index.html should omit data-projects on #contact-form"
    );
    assert.doesNotMatch(
      indexHtml,
      /Direct form delivery is temporarily unavailable|Please fix the following fields:/,
      "dist/index.html should not inline contactForm.ts validation/submission code"
    );

    const astroDir = path.join(distDir, "_astro");
    const jsFiles = fs.readdirSync(astroDir).filter((name) => name.endsWith(".js"));
    const contactFormChunks = jsFiles.filter((name) => {
      const content = fs.readFileSync(path.join(astroDir, name), "utf8");
      return (
        content.includes("Direct form delivery is temporarily unavailable") &&
        content.includes("Please fix the following fields:")
      );
    });
    assert.equal(
      contactFormChunks.length,
      1,
      `Expected exactly 1 lazy contactForm chunk in dist/_astro/, found: ${contactFormChunks.join(", ")}`
    );

    const decodeAttr = (val) => val.replace(/&#34;|&quot;/g, '"');

    const apexHtml = readDist("projects/apex/index.html");
    const apexMatch = apexHtml.match(/<form\b[^>]*id="contact-form"[^>]*data-projects="([^"]+)"/i);
    assert.ok(
      apexMatch,
      "dist/projects/apex/index.html should retain data-projects on #contact-form"
    );
    assert.deepEqual(
      JSON.parse(decodeAttr(apexMatch[1])),
      { apex: "Apex Coding Agent" },
      "dist/projects/apex/index.html should scope data-projects to only the apex project"
    );

    const gHelperHtml = readDist("projects/g-helper-linux/index.html");
    const gHelperMatch = gHelperHtml.match(
      /<form\b[^>]*id="contact-form"[^>]*data-projects="([^"]+)"/i
    );
    assert.ok(
      gHelperMatch,
      "dist/projects/g-helper-linux/index.html should retain data-projects on #contact-form"
    );
    assert.deepEqual(
      JSON.parse(decodeAttr(gHelperMatch[1])),
      { "g-helper-linux": "G-Helper Linux" },
      "dist/projects/g-helper-linux/index.html should scope data-projects to only g-helper-linux"
    );
  });

  it("uses --control-border or >= 3:1 contrast borders on footer inputs, textarea, and copy button", () => {
    function parseHex(hex) {
      const clean = hex.replace(/^#/, "");
      const full =
        clean.length === 3
          ? clean
              .split("")
              .map((c) => c + c)
              .join("")
          : clean;
      assert.match(full, /^[0-9a-f]{6}$/i, `unexpected hex color: ${hex}`);
      return [
        parseInt(full.slice(0, 2), 16),
        parseInt(full.slice(2, 4), 16),
        parseInt(full.slice(4, 6), 16),
      ];
    }

    function relativeLuminance(hex) {
      const [r, g, b] = parseHex(hex).map((c) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function contrastRatio(hexA, hexB) {
      const l1 = relativeLuminance(hexA);
      const l2 = relativeLuminance(hexB);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const astroAssetsDir = path.join(distDir, "_astro");
    const cssFiles = fs
      .readdirSync(astroAssetsDir)
      .filter((name) => name.endsWith(".css"))
      .map((name) => fs.readFileSync(path.join(astroAssetsDir, name), "utf8"));
    const allCss = cssFiles.join("\n");

    assert.match(
      allCss,
      /\.ground-inverse[^{]*\{[^}]*--control-border\s*:/,
      "built CSS must define --control-border on .ground-inverse"
    );

    function findRuleBodies(selectorPattern) {
      const bodies = [];
      const ruleRe = /([^{}@]+)\{([^{}]+)\}/g;
      let match;
      while ((match = ruleRe.exec(allCss)) !== null) {
        const selectors = match[1].split(",").map((s) => s.trim());
        if (selectors.some((sel) => selectorPattern.test(sel))) {
          bodies.push(match[2]);
        }
      }
      return bodies;
    }

    function assertHighContrastBorder(label, selectorPattern, adjacentBackgrounds) {
      const bodies = findRuleBodies(selectorPattern);
      assert.ok(bodies.length > 0, `missing built CSS rule for ${label}`);

      const borderDecls = bodies.flatMap((body) =>
        [...body.matchAll(/(?:^|;)\s*border(?:-color)?\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())
      );
      assert.ok(borderDecls.length > 0, `missing border declaration for ${label}`);

      const value = borderDecls[borderDecls.length - 1];
      const varMatch = value.match(/var\(\s*--control-border(?:\s*,\s*(#[0-9a-f]{3,6}))?\s*\)/i);
      if (varMatch) {
        if (varMatch[1]) {
          for (const bg of adjacentBackgrounds) {
            const ratio = contrastRatio(varMatch[1], bg);
            assert.ok(
              ratio >= 3,
              `${label} fallback ${varMatch[1]} vs ${bg} contrast ${ratio.toFixed(2)}:1 is below 3:1`
            );
          }
        }
        return;
      }

      const hexMatch = value.match(/#[0-9a-f]{3,6}\b/i);
      assert.ok(
        hexMatch,
        `${label} border (${value}) must use var(--control-border) or an explicit hex color`
      );
      for (const bg of adjacentBackgrounds) {
        const ratio = contrastRatio(hexMatch[0], bg);
        assert.ok(
          ratio >= 3,
          `${label} border ${hexMatch[0]} vs ${bg} contrast ${ratio.toFixed(2)}:1 is below 3:1`
        );
      }
    }

    const footerGrounds = ["#111111", "#090a0c"];
    assertHighContrastBorder(
      ".form-field input",
      /^\.form-field(?:\[[^\]]+\])?\s+input(?:\[[^\]]+\])?$/,
      [...footerGrounds, "#161618"]
    );
    assertHighContrastBorder(
      ".form-field textarea",
      /^\.form-field(?:\[[^\]]+\])?\s+textarea(?:\[[^\]]+\])?$/,
      [...footerGrounds, "#161618"]
    );
    assertHighContrastBorder(
      ".email-row button",
      /^\.email-row(?:\[[^\]]+\])?\s+button(?:\[[^\]]+\])?$/,
      [...footerGrounds, "#18181b"]
    );
    assertHighContrastBorder(
      ".email-row button:hover",
      /^\.email-row(?:\[[^\]]+\])?\s+button(?:\[[^\]]+\])?:hover$/,
      [...footerGrounds, "#222226"]
    );
  });
});
