import type { Handler, Middleware } from '../http/context.js';

export function compose(middleware: readonly Middleware[], handler: Handler): Handler {
  return async (context) => {
    let last = -1;
    async function dispatch(index: number): Promise<void> {
      if (index <= last) throw new Error('next() called more than once');
      last = index;
      const current = middleware[index];
      if (current) await current(context, () => dispatch(index + 1));
      else await handler(context);
    }
    await dispatch(0);
  };
}
