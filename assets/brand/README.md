# Brand assets

- `studypods-icon-source.png`: the SP app icon as the designer supplied it.
- `studypods-icon-1024.png`: the cleaned master (crisp edges, transparent corners).

The SP icon is the app and browser icon, and it sits in front of the StudyPods wordmark in the site header
(`<Logo withMark />` in `src/components/layout/logo.tsx`). Everywhere else (footer, login, admin, share image)
shows the wordmark alone.

Generated from the source (kept in sync by hand if the icon changes):

| File | Size | Used for |
| --- | --- | --- |
| `src/app/favicon.ico` | 16, 32, 48 | browser tab |
| `src/app/icon.png` | 512 | browser icon link |
| `src/app/apple-icon.png` | 180, full bleed | iPhone/iPad home screen |
| `public/icons/icon-192.png`, `icon-512.png` | 192, 512 | installed app (manifest) |
| `public/icons/icon-maskable-512.png` | 512, full bleed, glyph at 80% | Android adaptive icon |
