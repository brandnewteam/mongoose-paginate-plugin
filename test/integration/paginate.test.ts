import { createRequire } from 'node:module';
import path from 'node:path';
import mongoose, { Schema, type Connection, type Types } from 'mongoose';
import mongooseLeanVirtuals from 'mongoose-lean-virtuals';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import paginate, { type PaginateFilter, type PaginateModel, type PaginateQueryHelpers } from '../../src/index.js';
import { createTestConnection } from './mongo-helper.js';

interface IAuthor {
  name: string;
  country: string;
}

interface IBook {
  title: string;
  author: Types.ObjectId;
  category: string;
  pages: number;
  published: boolean;
  rating: number;
  deleted?: boolean;
}

interface IBookVirtuals {
  summary: string;
}

type BookModel = PaginateModel<IBook, PaginateQueryHelpers<IBook>, {}, IBookVirtuals>;

describe('integration: Model.paginate and Query.prototype.paginate against MongoDB 7', () => {
  let connection: Connection;
  let cleanup: (() => Promise<void>) | undefined;
  let Author: mongoose.Model<IAuthor>;
  let Book: BookModel;
  let authorIds: Types.ObjectId[] = [];

  beforeAll(async () => {
    const ctx = await createTestConnection();
    connection = ctx.connection;
    cleanup = ctx.cleanup;

    const authorSchema = new Schema<IAuthor>({
      name: { type: String, required: true },
      country: { type: String, required: true },
    });
    Author = connection.model<IAuthor>('Author', authorSchema);

    const bookSchema = new Schema<IBook, BookModel, {}, PaginateQueryHelpers<IBook>, IBookVirtuals>(
      {
        title: { type: String, required: true },
        author: { type: Schema.Types.ObjectId, ref: 'Author', required: true },
        category: { type: String, required: true },
        pages: { type: Number, required: true },
        published: { type: Boolean, default: true },
        rating: { type: Number, required: true },
        deleted: { type: Boolean, default: false, select: false },
      },
      { timestamps: false },
    );

    bookSchema.virtual('summary').get(function () {
      return `${this.title} (${this.pages}p)`;
    });

    bookSchema.statics.findPublished = function (filter: Record<string, unknown> = {}, projection?: any) {
      return this.find({ ...filter, published: true }, projection);
    };

    bookSchema.plugin(mongooseLeanVirtuals);
    bookSchema.plugin(paginate);

    Book = connection.model<IBook, BookModel>('Book', bookSchema);

    const authors = await Author.insertMany([
      { name: 'Ada Lovelace', country: 'UK' },
      { name: 'Alan Turing', country: 'UK' },
      { name: 'Grace Hopper', country: 'US' },
    ]);
    authorIds = authors.map((a) => a._id);

    const docs: IBook[] = [];
    for (let i = 1; i <= 25; i++) {
      docs.push({
        title: i % 2 === 0 ? `Book ${String(i).padStart(2, '0')}` : `book ${String(i).padStart(2, '0')}`,
        author: authorIds[(i - 1) % authorIds.length]!,
        category: i <= 15 ? 'tech' : 'science',
        pages: 100 + i * 10,
        published: i <= 20,
        rating: (i % 5) + 1,
        deleted: i > 23,
      });
    }
    await Book.insertMany(docs);
  });

  afterEach(() => {
    delete paginate.options;
  });

  afterAll(async () => {
    await cleanup?.();
  });

  it('paginates with default options (page 1, limit 10)', async () => {
    const res = await Book.paginate();

    expect(res.docs).toHaveLength(10);
    expect(res.totalDocs).toBe(25);
    expect(res.limit).toBe(10);
    expect(res.totalPages).toBe(3);
    expect(res.page).toBe(1);
    expect(res.pagingCounter).toBe(1);
    expect(res.hasPrevPage).toBe(false);
    expect(res.hasNextPage).toBe(true);
    expect(res.prevPage).toBeNull();
    expect(res.nextPage).toBe(2);
    expect(res.offset).toBeUndefined();
  });

  it('navigates pages and accepts numeric string page/limit (req.query style)', async () => {
    const res = await Book.paginate(
      { category: 'tech' },
      { page: '2', limit: '6', sort: { pages: 1 } },
    );

    expect(res.totalDocs).toBe(15);
    expect(res.limit).toBe(6);
    expect(res.totalPages).toBe(3);
    expect(res.page).toBe(2);
    expect(res.pagingCounter).toBe(7);
    expect(res.hasPrevPage).toBe(true);
    expect(res.hasNextPage).toBe(true);
    expect(res.prevPage).toBe(1);
    expect(res.nextPage).toBe(3);
    expect(res.docs.map((d) => d.pages)).toEqual([170, 180, 190, 200, 210, 220]);
  });

  it('returns empty docs with full metadata when limit is 0', async () => {
    const res = await Book.paginate({ category: 'tech' }, { limit: 0 });

    expect(res.docs).toEqual([]);
    expect(res.totalDocs).toBe(15);
    expect(res.limit).toBe(0);
    expect(res.totalPages).toBe(1);
    expect(res.page).toBe(1);
    expect(res.hasPrevPage).toBe(false);
    expect(res.hasNextPage).toBe(false);
    expect(res.prevPage).toBeNull();
    expect(res.nextPage).toBeNull();
  });

  it('supports offset pagination', async () => {
    const res = await Book.paginate({}, { offset: 20, limit: 10, sort: { pages: 1 } });

    expect(res.docs).toHaveLength(5);
    expect(res.totalDocs).toBe(25);
    expect(res.offset).toBe(20);
    expect(res.page).toBe(3);
    expect(res.pagingCounter).toBe(21);
    expect(res.hasPrevPage).toBe(true);
    expect(res.prevPage).toBe(2);
    expect(res.hasNextPage).toBe(false);
    expect(res.nextPage).toBeNull();
    expect(res.docs[0]?.pages).toBe(310);
  });

  it('returns all matching docs when pagination is false', async () => {
    const res = await Book.paginate({ category: 'science' }, { pagination: false, sort: { pages: 1 } });

    expect(res.docs).toHaveLength(10);
    expect(res.totalDocs).toBe(10);
    expect(res.limit).toBe(10);
    expect(res.totalPages).toBe(1);
    expect(res.page).toBe(1);
    expect(res.hasPrevPage).toBe(false);
    expect(res.hasNextPage).toBe(false);
  });

  it('ignores execution-level skip and limit when pagination is disabled', async () => {
    const options = { skip: 1, limit: 1, sort: { pages: -1 } };
    const all = await Book.paginate({ category: 'science' }, { pagination: false, options });

    expect(all.docs).toHaveLength(10);
    expect(all.docs[0]?.pages).toBe(350);
    expect(all.totalDocs).toBe(10);
    expect(all.limit).toBe(10);
    expect(options).toEqual({ skip: 1, limit: 1, sort: { pages: -1 } });

    const paged = await Book.paginate({ category: 'science' }, { page: 2, limit: 2, options });
    expect(paged.docs.map((doc) => doc.pages)).toEqual([330, 320]);
    expect(paged.totalDocs).toBe(10);
  });

  it('supports select, projection, populate, allowDiskUse, read, and options', async () => {
    const selected = await Book.paginate(
      {},
      {
        limit: 3,
        sort: { pages: 1 },
        select: 'title pages',
        allowDiskUse: true,
        read: { pref: 'primary' },
        options: { maxTimeMS: 5_000 },
      },
    );
    expect(selected.docs[0]?.title).toBe('book 01');
    expect(selected.docs[0]?.get('category')).toBeUndefined();

    const projected = await Book.paginate(
      {},
      {
        limit: 2,
        sort: { pages: 1 },
        projection: { title: 1, category: 1 },
        lean: true,
      },
    );
    expect(projected.docs[0]?.category).toBe('tech');
    expect(projected.docs[0]).not.toHaveProperty('pages');

    const populated = await Book.paginate(
      {},
      {
        limit: 3,
        sort: { pages: 1 },
        populate: { path: 'author', select: 'name' },
      },
    );
    const firstAuthor = populated.docs[0]?.author as unknown as { name: string; country?: string };
    expect(firstAuthor.name).toBe('Ada Lovelace');
    expect(firstAuthor.country).toBeUndefined();
  });

  it('preserves an explicit projection when rebuilding a chained query', async () => {
    const explicit = await Book.find({ pages: 350 }).select('+deleted').paginate();
    expect(explicit.docs[0]?.deleted).toBe(true);
  });

  // Mongoose 8 gained Query#sanitizeProjection() in 8.5 and Query#schemaLevelProjections() in 8.8.
  it('preserves sanitizeProjection when rebuilding a chained query', async (ctx) => {
    const query = Book.find({ pages: 350 });
    if (!('sanitizeProjection' in query) || typeof query.sanitizeProjection !== 'function') return ctx.skip();
    query.sanitizeProjection(true);
    const guarded = await query.select('+deleted').paginate();
    expect(guarded.docs[0]?.pages).toBe(350);
    expect(guarded.docs[0]?.deleted).toBeUndefined();
  });

  it('preserves schemaLevelProjections when rebuilding a chained query', async (ctx) => {
    const query = Book.find({ pages: 350 });
    if (!('schemaLevelProjections' in query) || typeof query.schemaLevelProjections !== 'function') return ctx.skip();
    query.schemaLevelProjections(false);
    const unprojected = await query.paginate();
    expect(unprojected.docs[0]?.deleted).toBe(true);
  });

  it('respects strictQuery on a chained filter', async () => {
    const query = Book.find().where('missingField').equals(1).setOptions({ strictQuery: 'throw' });
    await expect(query.paginate()).rejects.toMatchObject({ name: 'StrictModeError' });
  });

  it('preserves filter sanitization for both count-only and find-only queries', async () => {
    const filter = { pages: { $gte: 340 } };
    const query = () => Book.find(filter).setOptions({ sanitizeFilter: true });
    const castError = { name: 'CastError', path: 'pages' };
    await expect(query().paginate({ pagination: false })).rejects.toMatchObject(castError);

    // Mongoose's own countDocuments() ignores sanitizeFilter before 8.24.3 and 9.9.2.
    // The count-only path forwards the option either way and follows what Mongoose does with it.
    const countSanitizes = await Book.countDocuments(filter)
      .setOptions({ sanitizeFilter: true })
      .then(() => false, () => true);
    if (countSanitizes) {
      await expect(query().paginate({ limit: 0 })).rejects.toMatchObject(castError);
    } else {
      expect((await query().paginate({ limit: 0 })).totalDocs).toBe(2);
    }

    const override = await query().paginate({ options: { sanitizeFilter: false } });
    expect(override.totalDocs).toBe(2);
    expect(override.docs).toHaveLength(2);
  });

  it('preserves translateAliases on a chained query', async () => {
    interface IAliasDoc {
      full_name: string;
      name?: string;
    }
    const aliasSchema = new Schema<IAliasDoc>({
      full_name: { type: String, alias: 'name', required: true },
    });
    aliasSchema.plugin(paginate);
    const AliasModel = connection.model<IAliasDoc, PaginateModel<IAliasDoc>>(
      'AliasItem',
      aliasSchema,
    );
    await AliasModel.insertMany([{ full_name: 'Alice' }, { full_name: 'Bob' }]);

    const res = await AliasModel.find({ name: 'Alice' })
      .setOptions({ translateAliases: true })
      .paginate();

    expect(res.totalDocs).toBe(1);
    expect(res.docs).toHaveLength(1);
    expect(res.docs[0]?.full_name).toBe('Alice');
  });

  it('applies collation consistently to both find and countDocuments', async () => {
    const res = await Book.paginate(
      { title: 'BOOK 01' },
      {
        collation: { locale: 'en', strength: 2 },
        sort: { title: 1 },
      },
    );

    expect(res.totalDocs).toBe(1);
    expect(res.docs).toHaveLength(1);
    expect(res.docs[0]?.title).toBe('book 01');
  });

  it('supports lean, leanWithId (true/false), and leanWithVirtuals', async () => {
    const leanDefault = await Book.paginate({}, { limit: 2, sort: { pages: 1 }, lean: true });
    const firstLean = leanDefault.docs[0]!;
    expect(firstLean).not.toBeInstanceOf(mongoose.Document);
    expect(firstLean.id).toBe(String(firstLean._id));

    const leanNoId = await Book.paginate(
      {},
      { limit: 2, sort: { pages: 1 }, lean: true, leanWithId: false },
    );
    expect(leanNoId.docs[0]?.id).toBeUndefined();

    const leanVirtuals = await Book.paginate(
      {},
      { limit: 2, sort: { pages: 1 }, lean: true, leanWithVirtuals: true },
    );
    expect((leanVirtuals.docs[0] as unknown as IBookVirtuals).summary).toBe('book 01 (110p)');
  });

  it('lets chained lean(false) override plugin defaults and respects per-call overrides', async () => {
    paginate.options = { lean: true };
    const defaultPage = await Book.find().paginate();
    expect(defaultPage.docs[0]).not.toBeInstanceOf(mongoose.Document);

    const hydrated = await Book.find().lean(false).paginate();
    expect(hydrated.docs[0]).toBeInstanceOf(mongoose.Document);

    const perCall = await Book.find().lean(false).paginate({ lean: true });
    expect(perCall.docs[0]).not.toBeInstanceOf(mongoose.Document);
  });

  it('aligns native schema lean across Model.paginate and chained queries', async () => {
    type ItemDoc = { code: string };
    const schemaOptions = { lean: true, timestamps: false };
    const schema = new Schema<ItemDoc>({ code: String }, schemaOptions);
    schema.plugin(paginate);
    const Item = connection.model<ItemDoc, PaginateModel<ItemDoc>>('LeanItem', schema);
    await Item.create({ code: 'A' });

    const defaultPage = await Item.paginate();
    const defaultChained = await Item.find().paginate();
    expect(defaultPage.docs[0]).not.toBeInstanceOf(mongoose.Document);
    expect(defaultChained.docs[0]).not.toBeInstanceOf(mongoose.Document);
    expect((defaultPage.docs[0] as any).id).toBe(String(defaultPage.docs[0]?._id));
    expect((defaultChained.docs[0] as any).id).toBe(String(defaultChained.docs[0]?._id));

    const noId = await Item.paginate({}, { leanWithId: false });
    expect((noId.docs[0] as any).id).toBeUndefined();

    const hydrated = await Item.find().lean(false).paginate();
    expect(hydrated.docs[0]).toBeInstanceOf(mongoose.Document);

    paginate.options = { lean: false };
    const globalHydrated = await Item.paginate();
    const globalChainedHydrated = await Item.find().paginate();
    expect(globalHydrated.docs[0]).toBeInstanceOf(mongoose.Document);
    expect(globalChainedHydrated.docs[0]).toBeInstanceOf(mongoose.Document);
  });

  it('supports useEstimatedCount, useCustomCountFn, and customFind', async () => {
    const estimated = await Book.paginate({}, { limit: 5, useEstimatedCount: true });
    expect(estimated.totalDocs).toBe(25);
    expect(estimated.docs).toHaveLength(5);

    const customCount = await Book.paginate(
      { category: 'tech' },
      {
        limit: 5,
        useCustomCountFn: async () => 100,
      },
    );
    expect(customCount.totalDocs).toBe(100);
    expect(customCount.totalPages).toBe(20);
    expect(customCount.docs).toHaveLength(5);

    const customFind = await Book.paginate(
      {},
      {
        limit: 5,
        customFind: 'findPublished',
        useCustomCountFn: () => Book.countDocuments({ published: true }),
      },
    );
    expect(customFind.totalDocs).toBe(20);
    expect(customFind.docs.every((d) => d.published)).toBe(true);
  });

  it('reports the returned documents as the total when pagination is false', async () => {
    const filter = { category: 'science' };

    const estimated = await Book.paginate(filter, { pagination: false, useEstimatedCount: true });
    expect(estimated.docs).toHaveLength(10);
    expect(estimated.totalDocs).toBe(10);
    expect(estimated.limit).toBe(10);

    const customCount = await Book.paginate(filter, {
      pagination: false,
      useCustomCountFn: () => 999,
    });
    expect(customCount.docs).toHaveLength(10);
    expect(customCount.totalDocs).toBe(10);

    paginate.options = { useEstimatedCount: true };
    const chained = await Book.find(filter).paginate({ pagination: false });
    expect(chained.docs).toHaveLength(10);
    expect(chained.totalDocs).toBe(10);
  });

  it('passes the filter to useCustomCountFn from Model.paginate and chained queries', async () => {
    const seen: unknown[] = [];
    const useCustomCountFn = (query: PaginateFilter<IBook>) => {
      seen.push(query);
      return Book.countDocuments(query);
    };

    const fromStatic = await Book.paginate({ category: 'tech' }, { limit: 5, useCustomCountFn });
    expect(fromStatic.totalDocs).toBe(15);

    const fromChain = await Book.find({ category: 'science' }).paginate({ limit: 5, useCustomCountFn });
    expect(fromChain.totalDocs).toBe(10);

    expect(seen).toEqual([{ category: 'tech' }, { category: 'science' }]);
  });

  it('refuses a customFind that is not a find query and leaves the data untouched', async () => {
    const filter = { category: 'science' };
    for (const options of [{}, { pagination: false }]) {
      await expect(
        Book.paginate(filter, { ...options, customFind: 'deleteMany' }),
      ).rejects.toThrow(/must return a find query/);
    }
    await expect(Book.paginate(filter, { customFind: 'findOne' })).rejects.toThrow(TypeError);

    expect(await Book.countDocuments(filter)).toBe(10);
  });

  it('supports customLabels, label omission, meta nesting, and global paginate.options', async () => {
    paginate.options = {
      limit: 4,
      customLabels: {
        docs: 'items',
        totalDocs: 'total',
      },
    };

    const res = await Book.paginate(
      { category: 'tech' },
      {
        page: 2,
        customLabels: {
          meta: 'paginator',
          pagingCounter: false,
        },
      },
    );

    expect(res.items).toHaveLength(4);
    expect(res.paginator).toEqual({
      total: 15,
      limit: 4,
      totalPages: 4,
      page: 2,
      hasPrevPage: true,
      hasNextPage: true,
      prevPage: 1,
      nextPage: 3,
    });
    expect(res.paginator.pagingCounter).toBeUndefined();
  });

  it('supports schema.query.paginate chainable helper', async () => {
    const res = await Book.find({ category: 'tech' })
      .sort({ pages: -1 })
      .select('title pages author')
      .populate('author', 'name')
      .lean()
      .paginate({ page: 1, limit: 3 });

    expect(res.totalDocs).toBe(15);
    expect(res.limit).toBe(3);
    expect(res.docs).toHaveLength(3);
    expect(res.docs.map((d) => d.pages)).toEqual([250, 240, 230]);
    expect((res.docs[0] as any).id).toBe(String(res.docs[0]?._id));
    expect((res.docs[0] as any).author.name).toBeTruthy();
  });

  it('propagates lean to populated references and replaces populate per call', async () => {
    const byAuthor = () => Book.find().populate<{ author: mongoose.HydratedDocument<IAuthor> }>('author');
    for (const lean of [true, false]) {
      const { docs } = await byAuthor().paginate({ lean, limit: 1 });
      const book = docs[0]!;
      expect(book.author.name).toBeTruthy();
      expect('save' in book).toBe(!lean);
      expect('save' in book.author).toBe(!lean);
    }
    const cleared = await byAuthor().paginate({ lean: true, populate: [], limit: 1 });
    expect(cleared.docs[0]?.author).toBeInstanceOf(mongoose.Types.ObjectId);

    const repeated = await byAuthor().paginate({ populate: 'author', lean: false });
    expect(repeated.docs[0]?.author).toBeInstanceOf(Author);
    const captured = await Book.find().lean().populate('author').lean(false).paginate();
    expect(captured.docs[0]).toBeInstanceOf(Book);
    expect(captured.docs[0]?.author).toHaveProperty('name');
    expect(captured.docs[0]?.author).not.toHaveProperty('save');
    const reset = await Book.find().lean().populate('author').paginate({ populate: 'author', lean: false });
    expect(reset.docs[0]?.author).toBeInstanceOf(Author);
    for (const lean of [true, false]) {
      const { docs } = await byAuthor().paginate({
        lean,
        populate: [{ path: 'author', options: { lean: !lean } }],
        limit: 1,
      });
      expect(docs[0] instanceof Book).toBe(!lean);
      expect(docs[0]?.author instanceof Author).toBe(lean);
    }
  });

  it('keeps metadata out of lean results when a typed selection names every schema field but excludes _id', async () => {
    const query = Book.find({ pages: 110 })
      .select<IBook>('title author category pages published rating deleted -_id').lean();
    const page = await query.paginate();
    const direct = await query;
    for (const book of [direct[0], page.docs[0]]) {
      expect(book).toHaveProperty('title', 'book 01');
      expect(book).not.toHaveProperty('_id');
      expect(book).not.toHaveProperty('__v');
    }
  });

  it('keeps metadata when a lean query excludes only an optional field', async () => {
    interface Note { code: string; text?: string }
    const schema = new Schema<Note>({ code: String, text: String });
    schema.plugin(paginate);
    const Notes = connection.model<Note, PaginateModel<Note>>('Note', schema);
    const original = await Notes.create({ code: 'X', text: 'private' });
    const query = Notes.find().select<Omit<Note, 'text'>>({ text: 0 }).lean();
    const page = await query.paginate();
    const direct = await query;
    for (const note of [direct[0], page.docs[0]]) {
      expect(note).toMatchObject({ code: 'X', _id: original._id, __v: 0 });
      expect(note).not.toHaveProperty('text');
    }
  });

  it('applies runtime field lists to direct reads and lean pages', async () => {
    for (const hideId of [true, false]) {
      const fields: string[] = hideId ? ['title', '-_id'] : ['title'];
      const query = Book.find({ pages: 110 }).select<Pick<IBook, 'title'>>(fields).lean();
      const page = await query.paginate();
      const direct = await query;
      for (const book of [direct[0], page.docs[0]]) {
        expect(book?.title).toBe('book 01');
        expect(book?._id !== undefined).toBe(!hideId);
        expect(book).not.toHaveProperty('__v');
        expect(book).not.toHaveProperty('pages');
      }
    }
  });

  it('merges lean independently of projection and population', async () => {
    const projected = await Book.find({}, { title: 1, _id: 0 }).paginate({ lean: true });
    expect(projected.docs[0]).toEqual({ title: expect.any(String) });
    const selected = () => Book.find().select<Pick<IBook, 'title'>>('title');
    const restored = await selected().paginate({ populate: [], lean: false });
    expect(restored.docs[0]).toBeInstanceOf(Book);
    expect(restored.docs[0]?.toObject()).not.toHaveProperty('pages');
    const replacement = await selected().lean().paginate({ select: 'pages' });
    expect(replacement.docs[0]?.pages).toBeTypeOf('number');
    expect(replacement.docs[0]).not.toHaveProperty('title');
    for (const lean of [undefined, false]) {
      const { docs } = await selected().lean().paginate({ lean, populate: [], limit: 1 });
      expect(docs[0]?.title).toBeTruthy();
      expect(docs[0] instanceof Book).toBe(lean === false);
    }
  });

  it('uses the last populate options for each path on both the page and the direct query', async () => {
    for (const lean of [true, false]) {
      const byAuthor = Book.find({ pages: 110 })
        .populate<{ author: mongoose.HydratedDocument<IAuthor> }>({ path: 'author', options: { lean: !lean } })
        .populate({ path: 'author', options: { lean } });
      const page = await byAuthor.paginate();
      const direct = await byAuthor;
      for (const book of [page.docs[0], direct[0]]) {
        expect(book).toBeInstanceOf(Book);
        expect(book?.author.name).toBe('Ada Lovelace');
        expect(book?.author instanceof Author).toBe(!lean);
      }
    }
  });

  it('retains the setOptions projection until the page supplies a replacement', async () => {
    const query = Book.find({ pages: 110 }).setOptions({ lean: true, projection: { title: 1, _id: 0 } });
    expect((await query.paginate()).docs).toEqual([{ title: 'book 01' }]);
    const hydrated = await query.paginate({ lean: false });
    expect(hydrated.docs[0]).toBeInstanceOf(Book);
    expect(hydrated.docs[0]?.toObject()).toEqual({ title: 'book 01' });
    const changed = await query.paginate({ select: 'pages' });
    expect(changed.docs[0]).toHaveProperty('pages', 110);
    expect(changed.docs[0]).toHaveProperty('_id');
    expect(changed.docs[0]).not.toHaveProperty('title');
    expect(await query).toEqual([{ title: 'book 01' }]);
    const nested = await Book.paginate({ pages: 110 }, {
      projection: { pages: 1 }, options: { projection: { title: 1, _id: 0 } }, lean: true,
    });
    expect(nested.docs).toEqual([{ title: 'book 01' }]);
  });

  it('combines select with projection and only forces paths excluded by the schema', async () => {
    const filter = { pages: 110 };
    const combined = await Book.find(filter).paginate({
      select: 'title', projection: { pages: 1, _id: 0 }, lean: true,
    });
    expect(combined.docs).toEqual([{ title: 'book 01', pages: 110 }]);
    const ordinary = await Book.paginate(filter, { select: 'title +pages', lean: true });
    expect(ordinary.docs[0]).not.toHaveProperty('pages');
    const hidden = await Book.paginate(filter, { select: 'title +deleted', lean: true });
    expect(hidden.docs[0]).toHaveProperty('deleted', false);
    for (const flag of [false, true]) {
      const { docs } = await Book.find(filter).paginate({ lean: true, projection: { pages: flag ? 0 : 1 } });
      expect(docs[0]?.title).toBe(flag ? 'book 01' : undefined);
      expect(docs[0]?.pages).toBe(flag ? undefined : 110);
    }
  });

  it('projects nested fields and array elements while preserving exclusions alongside $slice', async () => {
    interface Parcel {
      code: string;
      address: { city: string; zip: string };
      items: { sku: string; price: number }[];
    }
    const schema = new Schema<Parcel>({
      code: String, address: { city: String, zip: String }, items: [{ sku: String, price: Number }],
    });
    schema.plugin(paginate);
    const Parcels = connection.model<Parcel, PaginateModel<Parcel>>('Parcel', schema);
    await Parcels.create({
      code: 'A', address: { city: 'Roma', zip: '00100' },
      items: [{ sku: 'A1', price: 5 }, { sku: 'A2', price: 8 }],
    });
    const included = await Parcels.paginate({}, { lean: true, select: 'address.city' });
    expect(included.docs[0]?.address).toEqual({ city: 'Roma' });
    const excluded = await Parcels.find().paginate({ lean: true, select: '-address.zip' });
    expect(excluded.docs[0]?.address).toEqual({ city: 'Roma' });
    const list = await Parcels.find().paginate({ lean: true, projection: { 'items.sku': 1 } });
    expect(list.docs[0]?.items).toEqual([{ sku: 'A1' }, { sku: 'A2' }]);
    const sliced = await Parcels.paginate({}, { lean: true, projection: { _id: 0, code: 0, items: { $slice: 1 } } });
    expect(sliced.docs[0]).not.toHaveProperty('code');
    expect(sliced.docs[0]).not.toHaveProperty('_id');
    expect(sliced.docs[0]?.address.city).toBe('Roma');
    expect(sliced.docs[0]?.items).toHaveLength(1);
  });

  it('distinguishes an omitted lean argument from undefined and preserves the mode across operations', async () => {
    const filter = { pages: 110 };
    const codes = Book.distinct('title', filter).lean();
    expect((await codes.paginate()).docs[0]).not.toHaveProperty('save');
    expect(await codes).toEqual(['book 01']);
    const count = Book.find(filter).countDocuments().setOptions({ lean: true });
    expect((await count.paginate()).docs[0]).not.toHaveProperty('save');
    expect(await count).toBe(1);
    let distinct = Book.find(filter).distinct('title');
    distinct = distinct.lean(false);
    expect((await distinct.paginate({ options: { lean: true } })).docs[0]).toBeInstanceOf(Book);
    for (const flag of [undefined, false, true]) {
      const mapped = Book.find(filter).transform(rows => rows.map(row => row.title)).lean(flag);
      expect((await mapped.paginate()).docs[0] instanceof Book).toBe(flag !== true);
      expect(await mapped).toEqual(['book 01']);
    }
  });

  it('applies execution options before chained and per-call lean', async () => {
    const options = { lean: true };
    const fromStatic = await Book.paginate({}, { options });
    const fromQuery = await Book.find().paginate({ options });
    const fromSetter = await Book.find().setOptions(options).paginate();
    for (const page of [fromStatic, fromQuery, fromSetter]) {
      expect(page.docs[0]?.title).toBeTruthy();
      expect(page.docs[0]).not.toHaveProperty('save');
    }
    const chained = await Book.find().lean(false).paginate({ options });
    expect(chained.docs[0]).toBeInstanceOf(Book);
    const perCall = await Book.find().lean().paginate({ options, lean: false });
    expect(perCall.docs[0]).toBeInstanceOf(Book);
    const nested = await Book.find().lean().paginate({ options: { lean: false } });
    expect(nested.docs[0]).not.toHaveProperty('save');
  });

  it('keeps the query mode when an operation has the same result type as transform', async () => {
    const titles = () => Book.find().transform(rows => rows.map(row => row.title));
    const categories = await titles().distinct('category').lean().paginate();
    const counted = await Book.find().transform(rows => rows.length).countDocuments().lean().paginate();
    const populated = await titles().populate<{ author: IAuthor }>('author').paginate({ lean: true });
    for (const page of [categories, counted, populated]) {
      expect(page.docs[0]?.title).toBeTruthy();
      expect(page.docs[0]).not.toHaveProperty('save');
      expect(page.docs[0]).not.toHaveProperty('toUpperCase');
    }
    expect(populated.docs[0]?.author.name).toBeTruthy();
    const direct = Book.find({ category: 'tech' }).lean().distinct('category').orFail().lean(false);
    expect((await direct.paginate()).docs[0]).toBeInstanceOf(Book);
    expect(await direct).toEqual(['tech']);
  });

  it('keeps lean on single-document and write queries without executing a write', async () => {
    const filter = { pages: 110 };
    for (const lean of [true, false]) {
      const updated = await Book.findOneAndUpdate(filter, { pages: 1 }).lean(lean).paginate();
      const deleted = await Book.findOneAndDelete(filter).lean(lean).paginate();
      const replaced = await Book.findOneAndReplace(filter, { pages: 1 }).lean(lean).paginate();
      const single = await Book.find(filter).lean(lean).findOne().paginate();
      const fromOptions = await Book.findOneAndUpdate(filter, { pages: 1 }, { lean }).paginate();
      for (const page of [updated, deleted, replaced, single, fromOptions]) {
        expect(page.docs[0]?.pages).toBe(110);
        expect(page.docs[0] instanceof Book).toBe(!lean);
      }
    }
    const restored = await Book.findOneAndUpdate(filter, { pages: 1 }).lean().lean(false).paginate();
    expect(restored.docs[0]).toBeInstanceOf(Book);
    expect(await Book.countDocuments(filter)).toBe(1);
  });

  it('keeps metadata and document mode when executing the original update', async () => {
    for (const lean of [true, false]) {
      const query = Book.findOneAndUpdate({ pages: 110 }, { pages: 110 }, { includeResultMetadata: true }).lean(lean);
      const page = await query.paginate();
      expect(page.docs[0]?.pages).toBe(110);
      const result = await query;
      expect(result.value?.pages).toBe(110);
      expect(result.value instanceof Book).toBe(!lean);
    }
  });

  it('paginates the matching documents and leaves the distinct query executable', async () => {
    const categories = Book.find({ category: 'tech' }).distinct('category');
    const page = await categories.paginate();
    expect(page.totalDocs).toBe(15);
    expect(page.docs).toHaveLength(10);
    expect(page.docs[0]).toBeInstanceOf(Book);
    expect(page.docs[0]?.save).toBeTypeOf('function');
    for (const lean of [true, false]) {
      const { docs } = await categories.paginate({ lean, sort: { pages: 1 }, limit: 2 });
      expect(docs.map(book => book.title)).toEqual(['book 01', 'Book 02']);
      for (const book of docs) {
        expect(book.category).toBe('tech');
        expect('save' in book).toBe(!lean);
        expect(book).not.toHaveProperty('toUpperCase');
      }
    }
    expect(await categories).toEqual(['tech']);

    const chained = Book.find({ category: 'tech' }).lean().distinct('category');
    expect((await chained.paginate()).docs[0]).not.toHaveProperty('save');
    expect((await chained.paginate({ lean: false })).docs[0]).toBeInstanceOf(Book);
    const reversed = Book.distinct('category', { category: 'tech' }).lean();
    expect((await reversed.paginate()).docs[0]).not.toHaveProperty('save');
    expect(await reversed).toEqual(['tech']);
  });

  it('keeps projected fields and the last lean setting when paginating distinct', async () => {
    const filter = { category: 'tech' };
    const projected = Book.find(filter, { title: 1 }).lean().distinct('category');
    const plain = await projected.paginate({ sort: { pages: 1 }, limit: 1 });
    expect(plain.totalDocs).toBe(15);
    expect(plain.docs[0]?.title).toBe('book 01');
    expect(plain.docs[0]).not.toHaveProperty('pages');
    expect(plain.docs[0]).not.toHaveProperty('save');

    const restored = projected.lean(false);
    const hydrated = await restored.paginate({ limit: 1 });
    expect(hydrated.docs[0]).toBeInstanceOf(Book);
    expect(hydrated.docs[0]?.save).toBeTypeOf('function');
    expect(hydrated.docs[0]?.toObject()).not.toHaveProperty('pages');
    expect(await restored).toEqual(['tech']);

    for (const lean of [true, false]) {
      const query = Book.find(filter).select<Pick<IBook, 'title'>>('title')
        .lean().lean(false).distinct('category').lean(lean);
      const { docs } = await query.paginate({ limit: 1 });
      expect(docs[0]?.title).toBeTruthy();
      expect('save' in docs[0]!).toBe(!lean);
      expect((await query.paginate({ lean: false, limit: 1 })).docs[0]).toBeInstanceOf(Book);
      expect(await query).toEqual(['tech']);
    }
  });

  it('uses only the filter of count and write operations without executing them', async () => {
    const filter = { pages: 110 };
    const count = await Book.countDocuments(filter).paginate();
    expect(count.docs[0]?.title).toBe('book 01');
    const update = await Book.updateOne(filter, { pages: 0 }).paginate();
    expect(update.docs[0]).toBeInstanceOf(Book);
    expect(update.docs[0]?.pages).toBe(110);
    const modified = await Book.findOneAndUpdate(filter, { pages: 0 }, { includeResultMetadata: true })
      .paginate();
    expect(modified.docs[0]).toBeInstanceOf(Book);
    expect(modified.docs[0]).not.toHaveProperty('lastErrorObject');
    const removal = await Book.deleteMany(filter).paginate({ lean: true });
    expect(removal.docs[0]?.title).toBe('book 01');
    expect(removal.docs[0]).not.toHaveProperty('save');
    expect(await Book.countDocuments(filter)).toBe(1);
  });

  it('resolves an async transform before calling then after orFail', async () => {
    const query = Book.findOne({ pages: 110 }).transform(async () => 'resolved').orFail();
    const result = await query.then(value => value.toUpperCase());
    expect(result).toBe('RESOLVED');
  });

  it('inherits lean but executes a new find without transform or orFail', async () => {
    for (const lean of [true, false]) {
      const { docs } = await Book.find().lean(lean).paginate({ limit: 1 });
      expect('save' in docs[0]!).toBe(!lean);
    }
    const transformed = Book.find().transform(rows => rows.map(row => ({ upper: row.title.toUpperCase() })));
    const page = await transformed.paginate({ lean: true, limit: 1 });
    expect(page.docs[0]?.title).toBeTruthy();
    expect(page.docs[0]).not.toHaveProperty('upper');
    expect((await transformed)[0]?.upper).toBeTruthy();

    const single = await Book.findOne().lean().orFail().paginate({ limit: 2 });
    expect(single.docs).toHaveLength(2);
    expect(single.docs[0]).not.toHaveProperty('save');
    const missing = await Book.findOne({ pages: -1 }).lean().orFail().paginate();
    expect(missing.docs).toEqual([]);
  });

  it('works cleanly with Mongoose 8/9 async pre-hooks without next callback', async () => {
    interface ISoftDoc {
      label: string;
      archived: boolean;
    }

    const hookLog: string[] = [];
    const softSchema = new Schema<ISoftDoc>({
      label: { type: String, required: true },
      archived: { type: Boolean, default: false },
    });

    // Mongoose 9 compatible async pre-hooks (no `next` parameter)
    softSchema.pre('find', async function () {
      hookLog.push('pre:find');
      this.where({ archived: false });
    });
    softSchema.pre('countDocuments', async function () {
      hookLog.push('pre:countDocuments');
      this.where({ archived: false });
    });
    softSchema.plugin(paginate);

    const SoftModel = connection.model<ISoftDoc, PaginateModel<ISoftDoc>>('SoftDoc', softSchema);
    await SoftModel.insertMany([
      { label: 'a', archived: false },
      { label: 'b', archived: false },
      { label: 'c', archived: true },
    ]);

    const res = await SoftModel.paginate({}, { page: 1, limit: 10, sort: { label: 1 } });
    expect(res.totalDocs).toBe(2);
    expect(res.docs.map((d) => d.label)).toEqual(['a', 'b']);
    expect(hookLog).toContain('pre:find');
    expect(hookLog).toContain('pre:countDocuments');
  });

  it('works as a CommonJS drop-in via require(dist/cjs/index.cjs)', async () => {
    const require = createRequire(import.meta.url);
    const cjsPath = path.resolve(process.cwd(), 'dist/cjs/index.cjs');
    const cjsPaginate = require(cjsPath);

    expect(typeof cjsPaginate).toBe('function');

    const cjsSchema = new Schema({ name: String, seq: Number });
    cjsSchema.plugin(cjsPaginate, { limit: 2 });

    const CjsModel = connection.model('CjsItem', cjsSchema) as unknown as PaginateModel<{
      name: string;
      seq: number;
    }>;

    await CjsModel.insertMany([
      { name: 'one', seq: 1 },
      { name: 'two', seq: 2 },
      { name: 'three', seq: 3 },
    ]);

    const res = await CjsModel.paginate({}, { sort: { seq: 1 } });
    expect(res.totalDocs).toBe(3);
    expect(res.limit).toBe(2);
    expect(res.docs.map((d) => d.name)).toEqual(['one', 'two']);

    const queryRes = await CjsModel.find({ seq: { $gte: 2 } })
      .sort({ seq: 1 })
      .paginate({ limit: 5 });
    expect(queryRes.totalDocs).toBe(2);
    expect(queryRes.docs.map((d) => d.name)).toEqual(['two', 'three']);
  });
});
