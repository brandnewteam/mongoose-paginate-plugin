# Repository guidelines

## Mongoose and TypeScript limitations

Before adding a workaround, reproduce the problem with native Mongoose on
the same versions and compiler settings. For inference issues, try a minimal
TypeScript example without Mongoose when possible.

- Fix regressions introduced by the plugin and add focused tests. Preserve
  the plugin's documented behavior even when native Mongoose types are less
  precise.
- If the same limitation exists upstream, document the affected case and
  any practical workaround. Track it separately when useful. Avoid adding
  complex types solely to compensate for upstream behavior.
- An upstream limitation alone should not block a release. Consider a
  plugin workaround when the limitation breaks a documented guarantee or
  a common pagination workflow and the fix is maintainable.

## Compatibility with `mongoose-paginate-v2`

This plugin is a replacement for `mongoose-paginate-v2`. Keep common
pagination calls familiar to ease migration. Full backward compatibility
with that package is optional. Favor correct results, predictable behavior
and maintainable types over reproducing legacy quirks or restoring omitted
features solely for parity.

Check the [migration guide](README.md#migrating-from-mongoose-paginate-v2)
before treating a difference as a bug. Document intentional differences
there and explain how callers can adapt. Evaluate changes to this plugin's
own public API separately from compatibility with `mongoose-paginate-v2`.

## Commits

Write commit subjects and bodies in English.
