import { expect as bunExpect } from 'bun:test';
import puppeteer, { type EvaluateFunc, type HTTPRequest, type JSHandle, type Page as CdpPage } from 'puppeteer-core';

export const origin = 'http://127.0.0.1:4471';
const endpoint = 'ws://127.0.0.1:9333';
const assertionTimeout = 5_000;
const desktop = { width: 1280, height: 720 };

function navigated(error: unknown) {
  return error instanceof Error && error.message.startsWith('Execution context was destroyed');
}

function poll<T>(read: () => T | Promise<T>, { timeout = assertionTimeout, message }: { timeout?: number; message?: string } = {}) {
  const retry = async (assert: (actual: Awaited<T>) => void) => {
    const deadline = Date.now() + timeout;
    while (true) {
      let actual: Awaited<T>;
      try {
        actual = await read();
      } catch (error) {
        if (!navigated(error) || Date.now() >= deadline) throw error;
        await Bun.sleep(50);
        continue;
      }
      try {
        assert(actual);
        return;
      } catch (error) {
        if (Date.now() >= deadline) throw error;
        await Bun.sleep(50);
      }
    }
  };
  return {
    toBe: (expected: unknown) => retry((actual) => bunExpect<unknown>(actual, message).toBe(expected)),
    toEqual: (expected: unknown) => retry((actual) => bunExpect<unknown>(actual, message).toEqual(expected)),
    toContainEqual: (expected: unknown) => retry((actual) => bunExpect<unknown>(actual, message).toContainEqual(expected)),
    toMatch: (expected: Match) => retry((actual) => bunExpect<unknown>(actual, message).toMatch(expected)),
    toMatchObject: (expected: object) => retry((actual) => bunExpect<unknown>(actual, message).toMatchObject(expected)),
  };
}

type Response = { status?: number; contentType?: string; json?: unknown; body?: string };

class Route {
  constructor(private readonly intercepted: HTTPRequest, private readonly payload?: string) {}

  request() {
    const request = this.intercepted;
    return {
      url: () => request.url(),
      method: () => request.method(),
      headers: () => request.headers(),
      postDataJSON: <T = Record<string, unknown>>(): T => JSON.parse(this.payload ?? 'null'),
    };
  }

  fulfill({ status = 200, json, body, contentType }: Response = {}) {
    const headers = this.intercepted.headers();
    return this.intercepted.respond({
      status,
      contentType: contentType ?? (json === undefined ? undefined : 'application/json'),
      body: json === undefined ? body : JSON.stringify(json),
      headers: {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
        'access-control-allow-headers': headers['access-control-request-headers'] ?? 'authorization, content-type, last-event-id',
        'access-control-allow-methods': headers['access-control-request-method'] ?? 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      },
    });
  }

  abort(_reason: 'internetdisconnected') {
    return this.intercepted.abort('internetdisconnected');
  }
}

type Handler = (route: Route) => void | Promise<void>;

function glob(pattern: string) {
  const source = pattern.split(/(\*\*|\*)/).map((part) => {
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${source}$`);
}

export class Page {
  private readonly routes: { pattern: RegExp; handler: Handler }[] = [];
  private readonly routingErrors: Error[] = [];

  constructor(readonly cdp: CdpPage) {}

  async intercept() {
    await this.cdp.setRequestInterception(true);
    this.cdp.on('request', async (request) => {
      if (request.isInterceptResolutionHandled()) return;
      try {
        const url = request.url();
        if (url.includes('/api/v1/') && request.method() === 'OPTIONS') {
          await new Route(request).fulfill({ status: 204 });
          return;
        }
        const match = this.routes.findLast(({ pattern }) => pattern.test(url));
        if (match) {
          const payload = request.hasPostData() ? await request.fetchPostData() : undefined;
          await match.handler(new Route(request, payload));
        } else if (url.includes('/api/v1/')) {
          throw new Error('No mock matched this API request');
        } else {
          await request.continue();
        }
      } catch (cause) {
        this.routingErrors.push(new Error(`Intercepting ${request.method()} ${request.url()}`, { cause }));
        if (!request.isInterceptResolutionHandled()) await request.abort().catch(() => {});
      }
    });
  }

  route(pattern: string, handler: Handler) {
    this.routes.push({ pattern: glob(pattern), handler });
  }

  assertRouting() {
    if (this.routingErrors.length) throw this.routingErrors[0];
  }

  on(event: 'request', handler: (request: HTTPRequest) => void) {
    this.cdp.on(event, handler);
  }

  goto(path: string) {
    return this.cdp.goto(new URL(path, origin).href, { waitUntil: 'load', timeout: 8_000 });
  }

  reload() {
    return this.cdp.reload({ waitUntil: 'load', timeout: 8_000 });
  }

  evaluate<T>(callback: () => T) {
    return this.cdp.evaluate(callback);
  }

  addInitScript(callback: () => void) {
    return this.cdp.evaluateOnNewDocument(callback);
  }

  setViewportSize(size: { width: number; height: number }) {
    return this.cdp.setViewport(size);
  }

  async loadStylesheets() {
    // The existing Lightpanda server may omit linked stylesheets. Load the
    // original same-origin CSS for assertions that depend on media queries.
    await this.cdp.evaluate(async () => {
      const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
      const missing = links.filter((link) => !link.sheet && new URL(link.href).origin === location.origin);
      const sheets = await Promise.all(missing.map(async (link) => {
        const response = await fetch(link.href);
        if (!response.ok) throw new Error(`Could not load ${link.href}: ${response.status}`);
        return response.text();
      }));
      for (const [index, css] of sheets.entries()) {
        const style = document.createElement('style');
        style.textContent = css;
        missing[index].after(style);
      }
    });
  }

  async captureDownloads() {
    await this.cdp.evaluate(() => {
      const blobs = new Map<string, Blob>();
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        if (blob instanceof Blob) blobs.set(url, blob);
        return url;
      };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        const blob = blobs.get(this.href);
        if (this.download && blob) {
          Object.assign(window, { lpDownload: blob.text().then((content) => ({ name: this.download, content })) });
        } else {
          click.call(this);
        }
      };
    });
  }

  readDownload() {
    return this.cdp.evaluate(() => (window as typeof window & {
      lpDownload?: Promise<{ name: string; content: string }>;
    }).lpDownload).then((file) => {
      if (!file) throw new Error('No download anchor was clicked');
      return file;
    });
  }

  readonly keyboard = {
    press: (key: string) => this.evaluateKey(key),
  };

  private evaluateKey(key: string) {
    return this.cdp.evaluate((key) => {
      const target = document.activeElement ?? document.body;
      const shiftKey = key === 'Shift+Tab';
      const ctrlKey = key.startsWith('Control+');
      const eventKey = key.split('+').at(-1)!;
      const fields = { key: eventKey, shiftKey, ctrlKey, bubbles: true, cancelable: true };
      const proceed = target.dispatchEvent(new KeyboardEvent('keydown', fields));
      if (proceed && eventKey === 'Enter' && target instanceof HTMLInputElement) {
        target.form?.requestSubmit();
      }
      target.dispatchEvent(new KeyboardEvent('keyup', fields));
    }, key);
  }

  locator(selector: string, filter?: TextFilter) { return this.root.locator(selector, filter); }
  getByRole(role: string, options?: RoleOptions) { return this.root.getByRole(role, options); }
  getByText(text: Match, options?: Exact) { return this.root.getByText(text, options); }
  getByLabel(text: Match, options?: Exact) { return this.root.getByLabel(text, options); }
  getByPlaceholder(text: Match) { return this.root.getByPlaceholder(text); }

  private get root() { return new Locator(this, []); }
}

type PageOptions = {
  viewport?: { width: number; height: number };
  reducedMotion?: boolean;
};

export async function newPage(options: PageOptions = {}) {
  const browser = await puppeteer.connect({ browserWSEndpoint: endpoint, protocolTimeout: 10_000, defaultViewport: desktop });
  try {
    const context = await browser.createBrowserContext();
    try {
      const page = new Page(await context.newPage());
      await page.intercept();
      if (options.viewport) await page.setViewportSize(options.viewport);
      if (options.reducedMotion) {
        await page.addInitScript(() => {
          const matchMedia = window.matchMedia.bind(window);
          window.matchMedia = (query) => {
            const result = matchMedia(query);
            if (query.includes('prefers-reduced-motion')) {
              Object.defineProperty(result, 'matches', { value: query.includes('reduce)') });
            }
            return result;
          };
        });
      }
      return {
        page,
        async close() {
          try {
            await context.close();
          } finally {
            browser.disconnect();
          }
        },
      };
    } catch (error) {
      await context.close();
      throw error;
    }
  } catch (error) {
    browser.disconnect();
    throw error;
  }
}

export function withPage(run: (fixtures: { page: Page }) => Promise<void>, options?: PageOptions) {
  return async () => {
    const { page, close } = await newPage(options);
    try {
      await run({ page });
    } finally {
      await close();
      page.assertRouting();
    }
  };
}

type Match = string | RegExp;
type Exact = { exact?: boolean };
type RoleOptions = Exact & { name?: Match; level?: number };
type TextFilter = { hasText?: Match };
type Pattern = string | { source: string; flags: string };
type Query =
  | { kind: 'role'; role: string; name?: Pattern; exact?: boolean; level?: number }
  | { kind: 'text' | 'label' | 'placeholder' | 'filter'; text: Pattern; exact?: boolean }
  | { kind: 'css'; selector: string }
  | { kind: 'first' };

function pattern(match: Match): Pattern {
  return typeof match === 'string' ? match : { source: match.source, flags: match.flags };
}

// This function runs in the browser. Scope every step to the previous locator.
function resolve(queries: Query[]): Element[] {
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const matches = (text: string, value: Pattern, exact = false) => {
    text = normalize(text);
    if (typeof value !== 'string') return new RegExp(value.source, value.flags).test(text);
    return exact ? text === normalize(value) : text.toLowerCase().includes(normalize(value).toLowerCase());
  };
  const text = (node: Node): string => {
    if (node instanceof Element && (node.matches('script, style, template, [aria-hidden="true"]') || node.hasAttribute('hidden'))) return '';
    if (!node.childNodes.length) return node.textContent ?? '';
    return Array.from(node.childNodes, text).join(' ');
  };
  const name = (element: Element) => {
    const ids = element.getAttribute('aria-labelledby');
    if (ids) return ids.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
    const labelled = element as HTMLInputElement;
    return element.getAttribute('aria-label')
      ?? (labelled.labels?.length ? Array.from(labelled.labels, text).join(' ') : null)
      ?? (element.matches('input[type=button], input[type=submit]') ? labelled.value : null)
      ?? (element instanceof HTMLImageElement ? element.alt : null)
      ?? text(element);
  };
  const implicit: Record<string, string> = {
    a: 'link', button: 'button', select: 'combobox', main: 'main', nav: 'navigation',
    aside: 'complementary', fieldset: 'group', li: 'listitem', tr: 'row',
    dialog: 'dialog', meter: 'meter', output: 'status',
  };
  const role = (element: Element) => {
    const explicit = element.getAttribute('role');
    if (explicit) return explicit.split(/\s+/)[0];
    const tag = element.localName;
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'section' && (element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby'))) return 'region';
    if (element instanceof HTMLInputElement) return element.type === 'submit' ? 'button' : element.type;
    return implicit[tag];
  };
  const available = (element: Element) => {
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.matches('[hidden], [aria-hidden="true"]')) return false;
      const style = getComputedStyle(ancestor);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };

  let scope: (Document | Element)[] = [document];
  for (const query of queries) {
    if (query.kind === 'first') {
      scope = scope.slice(0, 1);
    } else if (query.kind === 'filter') {
      scope = (scope as Element[]).filter((element) => matches(text(element), query.text, query.exact));
    } else if (query.kind === 'css') {
      scope = [...new Set(scope.flatMap((root) => Array.from(root.querySelectorAll(query.selector))))];
    } else {
      const candidates = [...new Set(scope.flatMap((root) => Array.from(root.querySelectorAll('*'))))];
      switch (query.kind) {
        case 'role':
          scope = candidates.filter((element) => role(element) === query.role
            && available(element)
            && (query.name === undefined || matches(name(element), query.name, query.exact))
            && (query.level === undefined || Number(element.getAttribute('aria-level') ?? element.localName.slice(1)) === query.level));
          break;
        case 'label':
          scope = candidates.filter((element) => element.matches('input, textarea, select, button, [aria-label], [aria-labelledby]')
            && matches(name(element), query.text, query.exact));
          break;
        case 'placeholder':
          scope = candidates.filter((element) => element.hasAttribute('placeholder')
            && matches(element.getAttribute('placeholder')!, query.text, query.exact));
          break;
        case 'text': {
          const found = candidates.filter((element) => !element.matches('script, style, template, head, title, noscript')
            && (matches(element.textContent ?? '', query.text, query.exact) || matches(text(element), query.text, query.exact)));
          const parents = new Set<Element>();
          for (const element of found) {
            for (let parent = element.parentElement; parent; parent = parent.parentElement) parents.add(parent);
          }
          scope = found.filter((element) => !parents.has(element));
          break;
        }
      }
    }
  }
  return scope as Element[];
}

class Locator {
  constructor(readonly page: Page, private readonly queries: Query[]) {}

  private add(query: Query) { return new Locator(this.page, [...this.queries, query]); }

  locator(selector: string, filter?: TextFilter) { return this.add({ kind: 'css', selector }).filter(filter); }
  filter({ hasText }: TextFilter = {}) {
    return hasText === undefined ? this : this.add({ kind: 'filter', text: pattern(hasText) });
  }
  first() { return this.add({ kind: 'first' }); }
  getByRole(role: string, { name, ...options }: RoleOptions = {}) {
    return this.add({ kind: 'role', role, ...options, name: name === undefined ? undefined : pattern(name) });
  }
  getByText(text: Match, options: Exact = {}) { return this.add({ kind: 'text', text: pattern(text), ...options }); }
  getByLabel(text: Match, options: Exact = {}) { return this.add({ kind: 'label', text: pattern(text), ...options }); }
  getByPlaceholder(text: Match) { return this.add({ kind: 'placeholder', text: pattern(text) }); }

  describe() { return JSON.stringify(this.queries); }

  async read<T, Args extends unknown[]>(callback: (elements: Element[], ...args: Args) => T, ...args: Args) {
    this.page.assertRouting();
    const elements = await this.page.cdp.evaluateHandle(resolve, this.queries);
    try {
      // The handle passes its Element[] value to the remote callback.
      const evaluate = callback as unknown as EvaluateFunc<[JSHandle<Element[]>, ...Args]>;
      return await this.page.cdp.evaluate(evaluate, elements, ...args) as Awaited<T>;
    } finally {
      await elements.dispose();
    }
  }

  async scrollIntoViewIfNeeded() {
    await poll(() => this.read((elements) => {
      const element = elements[0];
      if (!element) return false;
      const island = element.closest('astro-island');
      if (!island?.hasAttribute('ssr')) return true;
      element.scrollIntoView();
      return false;
    }), { timeout: assertionTimeout, message: this.describe() }).toBe(true);
  }

  private async act<T, Args extends unknown[]>(callback: (elements: Element[], ...args: Args) => T, ...args: Args) {
    await this.scrollIntoViewIfNeeded();
    return this.read(callback, ...args);
  }

  async click() {
    await this.scrollIntoViewIfNeeded();
    await this.read(([element]) => {
      if (!(element instanceof HTMLElement || element instanceof SVGElement)) throw new Error('Click target detached');
      element.focus();
      if (element instanceof HTMLElement) {
        const details = element.matches('summary:first-of-type') && element.parentElement instanceof HTMLDetailsElement
          ? element.parentElement
          : null;
        const wasOpen = details?.open;
        element.click();
        // Lightpanda does not always run the built-in summary activation on JS clicks.
        if (details) {
          if (details.open === wasOpen) details.open = !wasOpen;
          details.dispatchEvent(new Event('toggle'));
        }
      } else {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
    }).catch((error) => {
      if (!navigated(error)) throw error;
    });
  }

  tap() { return this.click(); }

  focus() { return this.act(([element]) => (element as HTMLElement | SVGElement).focus()); }

  fill(value: string) {
    return this.act(([element], value) => {
      const input = element as HTMLInputElement | HTMLTextAreaElement;
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }

  check() { return this.setChecked(true); }
  uncheck() { return this.setChecked(false); }

  private setChecked(checked: boolean) {
    return this.act(([element], checked) => {
      const input = element as HTMLInputElement;
      if (input.checked === checked) return;
      input.focus();
      input.click();
      if (input.type === 'radio' || input.checked !== checked) {
        input.checked = checked;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, checked);
  }

  async selectOption(option: string | { label: string }) {
    await this.scrollIntoViewIfNeeded();
    await poll(() => this.read(([element], option) => {
      const select = element as HTMLSelectElement;
      const options = Array.from(select.options);
      const selected = typeof option === 'string'
        ? options.find((item) => item.value === option) ?? options.find((item) => item.label === option)
        : options.find((item) => item.label === option.label);
      if (!selected) return false;
      select.focus();
      select.value = selected.value;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, option), { timeout: assertionTimeout, message: this.describe() }).toBe(true);
  }

  textContent() { return this.read(([element]) => element?.textContent?.trim() ?? null); }

  getAttribute(name: string) { return this.read(([element], key) => element?.getAttribute(key) ?? null, name); }

  async dragPointerBy(dx: number, dy: number) {
    for (const [type, x, y] of [
      ['pointerdown', 100, 100],
      ['pointermove', 100 + dx, 100 + dy],
      ['pointerup', 100 + dx, 100 + dy],
    ] as const) {
      await this.act(([element], type, x, y) => {
        element.dispatchEvent(new PointerEvent(type, {
          bubbles: true, pointerId: 1, clientX: x, clientY: y, button: 0,
          buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, pointerType: 'mouse',
        }));
      }, type, x, y);
    }
  }

  async dragTo(target: Locator) {
    const dispatch = (locator: Locator, type: string) => locator.act(([element], type) => {
      const state = window as typeof window & { lpDrag?: { data: DataTransfer; source: Element } };
      if (type === 'dragstart') state.lpDrag = { data: new DataTransfer(), source: element };
      const drag = state.lpDrag!;
      const send = (target: Element, eventType: string) => {
        const event = new Event(eventType, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: drag.data });
        target.dispatchEvent(event);
      };
      send(element, type);
      if (type === 'drop') {
        send(drag.source, 'dragend');
        delete state.lpDrag;
      }
    }, type);
    await dispatch(this, 'dragstart');
    await dispatch(target, 'dragover');
    await dispatch(target, 'drop');
  }

  async setInputFiles(file: { name: string; mimeType: string; buffer: Buffer }) {
    await this.act(([element], name, type, bytes) => {
      const input = element as HTMLInputElement;
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], name, { type }));
      input.files = data.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, file.name, file.mimeType, [...file.buffer]);
  }
}

type Timeout = { timeout?: number };
function locatorAssertions(locator: Locator, invert = false) {
  const check = async <T>(read: () => T | Promise<T>, condition: (value: T) => boolean, expected: unknown, options?: Timeout) => {
    const inspect = async () => {
      const actual = await read();
      return { passed: condition(actual) !== invert, actual };
    };
    await poll(inspect, {
      timeout: options?.timeout ?? assertionTimeout,
      message: `${locator.describe()} expected ${invert ? 'not ' : ''}${String(expected)}`,
    }).toMatchObject({ passed: true });
  };
  const texts = () => locator.read((elements) => elements.map((element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim()));
  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  const equals = (actual: string | undefined, value: Match, partial = false) => actual !== undefined
    && (typeof value === 'string' ? (partial ? actual.includes(normalize(value)) : actual === normalize(value)) : value.test(actual));
  const present = () => locator.read((elements) => elements.length);
  const visibility = () => locator.read((elements) => elements.some((element) => {
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.hasAttribute('hidden')) return false;
      const style = getComputedStyle(ancestor);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
    }
    return true;
  }));
  const enabled = () => locator.read(([element]) => element ? !element.matches(':disabled, [aria-disabled="true"]') : null);
  return {
    get not() { return locatorAssertions(locator, !invert); },
    toBeVisible: (options?: Timeout) => check(visibility, (actual) => actual, 'visible', options),
    toBeHidden: (options?: Timeout) => check(visibility, (actual) => !actual, 'hidden', options),
    toBeAttached: () => check(present, (actual) => actual > 0, 'attached'),
    toHaveCount: (count: number, options?: Timeout) => check(present, (actual) => actual === count, count, options),
    toHaveAttribute: (name: string, value: Match, options?: Timeout) =>
      check(() => locator.getAttribute(name), (actual) => actual !== null && equals(actual, value), `${name}=${value}`, options),
    toHaveText: (value: Match | Match[], options?: Timeout) => check(texts, (actual: string[]) =>
      Array.isArray(value) ? value.length === actual.length && value.every((item, index) => equals(actual[index], item))
        : actual.length === 1 && equals(actual[0], value), value, options),
    toContainText: (value: Match, options?: Timeout) => check(texts, (actual: string[]) => actual.some((item) => equals(item, value, true)), value, options),
    toHaveValue: (value: Match) => check(
      () => locator.read(([element]) => (element as HTMLInputElement | undefined)?.value),
      (actual) => typeof value === 'string' ? actual === value : actual !== undefined && value.test(actual), value),
    toBeDisabled: () => check(enabled, (actual) => actual === false, 'disabled'),
    toBeEnabled: () => check(enabled, (actual) => actual === true, 'enabled'),
    toBeFocused: () => check(() => locator.read(([element]) => element === document.activeElement), (actual) => actual, 'focused'),
    toBeChecked: () => check(() => locator.read(([element]) => (element as HTMLInputElement | undefined)?.checked), (actual) => actual === true, 'checked'),
  };
}

function pageAssertions(page: Page) {
  return {
    toHaveURL: (value: Match) => {
      const url = poll(() => {
        page.assertRouting();
        return page.cdp.url();
      });
      return typeof value === 'string' ? url.toBe(new URL(value, origin).href) : url.toMatch(value);
    },
    toHaveTitle: (title: RegExp) => poll(() => page.cdp.title(), { timeout: assertionTimeout }).toMatch(title),
  };
}

function assertions(value: Locator): ReturnType<typeof locatorAssertions>;
function assertions(value: Page): ReturnType<typeof pageAssertions>;
function assertions<T>(value: T, message?: string): ReturnType<typeof bunExpect<T>>;
function assertions(value: unknown, message?: string) {
  if (value instanceof Locator) return locatorAssertions(value);
  if (value instanceof Page) return pageAssertions(value);
  return bunExpect(value, message);
}

export const expect = Object.assign(assertions, { poll });
