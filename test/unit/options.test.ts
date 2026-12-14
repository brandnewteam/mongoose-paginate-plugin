import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUSTOM_LABELS,
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  normalizeOptions,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../../src/options.js';

describe('options parsing and normalization', () => {
  it('parses non-negative integers from numbers and numeric strings', () => {
    expect(parseNonNegativeInt(0, 10)).toBe(0);
    expect(parseNonNegativeInt('0', 10)).toBe(0);
    expect(parseNonNegativeInt(' 25 ', 10)).toBe(25);
    expect(parseNonNegativeInt(12.9, 10)).toBe(12);
    expect(parseNonNegativeInt('12.9', 10)).toBe(12);
    expect(parseNonNegativeInt(-1, 10)).toBe(10);
    expect(parseNonNegativeInt('-5', 10)).toBe(10);
    expect(parseNonNegativeInt('', 10)).toBe(10);
    expect(parseNonNegativeInt('   ', 10)).toBe(10);
    expect(parseNonNegativeInt('abc', 10)).toBe(10);
    expect(parseNonNegativeInt(Number.NaN, 10)).toBe(10);
    expect(parseNonNegativeInt(Number.POSITIVE_INFINITY, 10)).toBe(10);
    expect(parseNonNegativeInt(undefined, 10)).toBe(10);
  });

  it('parses positive integers and clamps values < 1 to fallback', () => {
    expect(parsePositiveInt(1, 1)).toBe(1);
    expect(parsePositiveInt('3', 1)).toBe(3);
    expect(parsePositiveInt(0, 1)).toBe(1);
    expect(parsePositiveInt('0', 1)).toBe(1);
    expect(parsePositiveInt(-4, 1)).toBe(1);
    expect(parsePositiveInt('invalid', 1)).toBe(1);
  });

  it('applies clean defaults when no options are provided', () => {
    const normalized = normalizeOptions([]);

    expect(normalized).toEqual({
      lean: undefined,
      leanWithId: true,
      leanWithVirtuals: false,
      pagination: true,
      limit: DEFAULT_LIMIT,
      page: DEFAULT_PAGE,
      offset: 0,
      useOffset: false,
      skip: 0,
      customLabels: DEFAULT_CUSTOM_LABELS,
      useEstimatedCount: false,
      customFind: 'find',
    });
  });

  it('accepts numeric strings for page, limit, and offset (e.g. from req.query)', () => {
    const paged = normalizeOptions([{ page: '3', limit: '20' }]);
    expect(paged.page).toBe(3);
    expect(paged.limit).toBe(20);
    expect(paged.skip).toBe(40);
    expect(paged.useOffset).toBe(false);

    const withOffset = normalizeOptions([{ offset: '15', limit: '5' }]);
    expect(withOffset.useOffset).toBe(true);
    expect(withOffset.offset).toBe(15);
    expect(withOffset.skip).toBe(15);

    const zeroLimit = normalizeOptions([{ limit: '0' }]);
    expect(zeroLimit.limit).toBe(0);
  });

  it('merges option layers in precedence order without letting undefined clobber defaults', () => {
    const globalDefaults = {
      limit: 25,
      lean: true,
      customLabels: { docs: 'items', totalDocs: 'total' },
      options: { maxTimeMS: 5000 },
    };
    const pluginDefaults = {
      limit: 50,
      customLabels: { totalPages: 'pageCount' },
    };
    const callOptions = {
      page: '2',
      limit: undefined,
      lean: false,
      customLabels: { limit: 'perPage' },
      options: { comment: 'orders-list' },
    };

    const normalized = normalizeOptions([globalDefaults, pluginDefaults, callOptions]);

    expect(normalized.limit).toBe(50);
    expect(normalized.page).toBe(2);
    expect(normalized.skip).toBe(50);
    expect(normalized.lean).toBe(false);
    expect(normalized.customLabels).toEqual({
      ...DEFAULT_CUSTOM_LABELS,
      docs: 'items',
      totalDocs: 'total',
      totalPages: 'pageCount',
      limit: 'perPage',
    });
    expect(normalized.options).toEqual({
      maxTimeMS: 5000,
      comment: 'orders-list',
    });
  });

  it('preserves explicit session: null opt-out when merging execution options', () => {
    const normalized = normalizeOptions([
      { options: { maxTimeMS: 2000 } },
      { options: { session: null } },
    ]);

    expect(normalized.options).toEqual({
      maxTimeMS: 2000,
      session: null,
    });
    expect(Object.prototype.hasOwnProperty.call(normalized.options, 'session')).toBe(true);
  });

  it('normalizes read option in object and string shorthand forms', () => {
    expect(normalizeOptions([{ read: 'secondaryPreferred' }]).read).toEqual({
      pref: 'secondaryPreferred',
    });
    expect(
      normalizeOptions([{ read: { pref: 'secondary', tags: [{ dc: 'eu' }] } }]).read,
    ).toEqual({
      pref: 'secondary',
      tags: [{ dc: 'eu' }],
    });
  });
});
