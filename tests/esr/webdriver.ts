// Just enough W3C WebDriver to drive geckodriver. Playwright can only drive its
// own patched Firefox builds, not a stock ESR.

type Json = Record<string, unknown>;

async function call(url: string, method: string, body?: Json) {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const { value } = (await res.json()) as { value: Json };
  if (!res.ok) throw new Error(`WebDriver ${method} ${url}: ${value.message}`);
  return value;
}

export class Session {
  private constructor(private base: string) {}

  static async start(driverUrl: string, capabilities: Json): Promise<Session> {
    const { sessionId } = await call(`${driverUrl}/session`, 'POST', {
      capabilities: { alwaysMatch: capabilities },
    });
    return new Session(`${driverUrl}/session/${sessionId}`);
  }

  async navigate(url: string) {
    await call(`${this.base}/url`, 'POST', { url });
  }

  /**
   * Run `fn` in the page and return its (awaited) result. `fn` is serialized,
   * so it can't close over anything: pass what it needs as `args`.
   */
  async run<A extends unknown[], R>(
    fn: (...args: A) => R | Promise<R>,
    ...args: A
  ): Promise<R> {
    const script = `const done = arguments[arguments.length - 1];
      Promise.resolve()
        .then(() => (${fn}).apply(null, Array.from(arguments).slice(0, -1)))
        .then((ok) => done({ ok }), (e) => done({ error: String(e) }));`;
    const result = (await call(`${this.base}/execute/async`, 'POST', {
      script,
      args,
    })) as { ok?: R; error?: string };
    if ('error' in result) throw new Error(`In page: ${result.error}`);
    return result.ok as R;
  }

  async end() {
    await call(this.base, 'DELETE');
  }
}
