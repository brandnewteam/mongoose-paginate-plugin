import { describe, expect, it } from 'vitest';
import { DEFAULT_CUSTOM_LABELS, normalizeCustomLabels } from '../../src/options.js';
import { computePaginationMetadata, formatPaginateResult } from '../../src/paginate.js';

describe('computePaginationMetadata', () => {
  it('computes metadata for first, middle, and last pages', () => {
    expect(
      computePaginationMetadata(25, {
        pagination: true,
        limit: 10,
        page: 1,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 25,
      limit: 10,
      totalPages: 3,
      page: 1,
      pagingCounter: 1,
      hasPrevPage: false,
      hasNextPage: true,
      prevPage: null,
      nextPage: 2,
    });

    expect(
      computePaginationMetadata(25, {
        pagination: true,
        limit: 10,
        page: 2,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 25,
      limit: 10,
      totalPages: 3,
      page: 2,
      pagingCounter: 11,
      hasPrevPage: true,
      hasNextPage: true,
      prevPage: 1,
      nextPage: 3,
    });

    expect(
      computePaginationMetadata(25, {
        pagination: true,
        limit: 10,
        page: 3,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 25,
      limit: 10,
      totalPages: 3,
      page: 3,
      pagingCounter: 21,
      hasPrevPage: true,
      hasNextPage: false,
      prevPage: 2,
      nextPage: null,
    });
  });

  it('handles empty collections cleanly', () => {
    expect(
      computePaginationMetadata(0, {
        pagination: true,
        limit: 10,
        page: 1,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 0,
      limit: 10,
      totalPages: 1,
      page: 1,
      pagingCounter: 1,
      hasPrevPage: false,
      hasNextPage: false,
      prevPage: null,
      nextPage: null,
    });
  });

  it('handles limit: 0 with metadata preserved', () => {
    expect(
      computePaginationMetadata(42, {
        pagination: true,
        limit: 0,
        page: 1,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 42,
      limit: 0,
      totalPages: 1,
      page: 1,
      pagingCounter: 1,
      hasPrevPage: false,
      hasNextPage: false,
      prevPage: null,
      nextPage: null,
    });
  });

  it('handles pagination: false', () => {
    expect(
      computePaginationMetadata(37, {
        pagination: false,
        limit: 10,
        page: 3,
        offset: 0,
        useOffset: false,
      }),
    ).toEqual({
      totalDocs: 37,
      limit: 37,
      totalPages: 1,
      page: 1,
      pagingCounter: 1,
      hasPrevPage: false,
      hasNextPage: false,
      prevPage: null,
      nextPage: null,
    });
  });

  it('handles aligned and unaligned offset pagination', () => {
    expect(
      computePaginationMetadata(25, {
        pagination: true,
        limit: 10,
        page: 1,
        offset: 10,
        useOffset: true,
      }),
    ).toEqual({
      totalDocs: 25,
      limit: 10,
      totalPages: 3,
      page: 2,
      pagingCounter: 11,
      hasPrevPage: true,
      hasNextPage: true,
      prevPage: 1,
      nextPage: 3,
      offset: 10,
    });

    // Unaligned offset reaching end of collection: offset 5 + limit 10 >= totalDocs 12
    expect(
      computePaginationMetadata(12, {
        pagination: true,
        limit: 10,
        page: 1,
        offset: 5,
        useOffset: true,
      }),
    ).toEqual({
      totalDocs: 12,
      limit: 10,
      totalPages: 2,
      page: 1,
      pagingCounter: 6,
      hasPrevPage: true,
      hasNextPage: false,
      prevPage: 1,
      nextPage: null,
      offset: 5,
    });
  });
});

describe('formatPaginateResult', () => {
  const sampleMeta = {
    totalDocs: 25,
    limit: 10,
    totalPages: 3,
    page: 2,
    pagingCounter: 11,
    hasPrevPage: true,
    hasNextPage: true,
    prevPage: 1,
    nextPage: 3,
  };

  it('formats result with default labels', () => {
    const res = formatPaginateResult([{ a: 1 }], sampleMeta, DEFAULT_CUSTOM_LABELS);
    expect(res).toEqual({
      docs: [{ a: 1 }],
      ...sampleMeta,
    });
  });

  it('supports customLabels renaming, field omission with false, and meta nesting', () => {
    const labels = normalizeCustomLabels([
      {
        docs: 'items',
        totalDocs: 'itemCount',
        limit: 'perPage',
        totalPages: 'pageCount',
        page: 'currentPage',
        pagingCounter: false,
        hasPrevPage: false,
        hasNextPage: false,
        prevPage: 'prev',
        nextPage: 'next',
        meta: 'paginator',
      },
    ]);

    const res = formatPaginateResult([{ a: 1 }], sampleMeta, labels);
    expect(res).toEqual({
      items: [{ a: 1 }],
      paginator: {
        itemCount: 25,
        perPage: 10,
        pageCount: 3,
        currentPage: 2,
        prev: 1,
        next: 3,
      },
    });
  });
});
