# @amnar/i18n (private)

English (default) and Romanian strings for the Amnar apps, on i18next and react-i18next. Not
published to npm.

- `src/en.ts` is the source of truth for keys; `src/ro.ts` is typed against it, so a missing or
  extra key fails the build.
- `t('settings.channels')` is type-checked: unknown keys do not compile.
- `useLanguage(language)` follows the language stored in the session (`setLanguage`).

To add a string: add it to `en.ts`, then to `ro.ts` (with correct ș and ț), then use `t()`.
