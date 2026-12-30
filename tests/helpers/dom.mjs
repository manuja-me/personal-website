export function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    contains: (name) => set.has(name),
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    toggle: (name, force) => {
      const next = force === undefined ? !set.has(name) : Boolean(force);
      if (next) set.add(name);
      else set.delete(name);
      return next;
    },
    get values() {
      return [...set];
    },
  };
}

export function createElementBase({ attrs = {} } = {}) {
  const attributes = new Map(Object.entries(attrs).map(([name, value]) => [name, String(value)]));
  const listeners = new Map();

  function createEvent(target, event = {}) {
    return {
      target,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...event,
    };
  }

  return {
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    hasAttribute(name) {
      return attributes.has(name);
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, event = {}) {
      const evt = createEvent(this, event);
      for (const fn of listeners.get(type) ?? []) {
        fn(evt);
      }
      return evt;
    },
    async dispatchEventAsync(type, event = {}) {
      const evt = createEvent(this, event);
      for (const fn of listeners.get(type) ?? []) {
        await fn(evt);
      }
      return evt;
    },
  };
}

export async function withFakeFormData(fn) {
  const origFormData = globalThis.FormData;
  globalThis.FormData = class FakeFormData {
    constructor(form) {
      this.form = form;
    }
  };
  try {
    return await fn();
  } finally {
    globalThis.FormData = origFormData;
  }
}
