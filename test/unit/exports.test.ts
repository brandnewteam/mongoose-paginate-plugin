import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

it('keeps the declaration entry point unavailable to runtime imports and require', () => {
  const types = 'mongoose-paginate-plugin/types';
  const require = createRequire(import.meta.url);
  const notExported = expect.objectContaining({ code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  expect(() => require.resolve(types)).toThrow(notExported);
  expect(() => import.meta.resolve(types)).toThrow(notExported);
});
