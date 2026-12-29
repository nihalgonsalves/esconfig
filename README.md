# esconfig

Shared ECMAScript Config (TypeScript, oxlint, oxfmt)

## Usage

1. Install

   ```sh
   pnpm add -D @nihalgonsalves/esconfig typescript oxlint oxfmt
   ```

   and either tsgolint or tsrs:

   ```sh
   pnpm add -D oxlint-tsgolint
   # or
   pnpm add -D tsrs
   ```

2. `tsconfig.json`

   ```json
   {
     "extends": "@nihalgonsalves/esconfig/tsconfig.shared.json",
     "compilerOptions": {
       "outDir": "./build",
       "rootDir": "./src"
     },
     "include": ["./src"]
   }
   ```

3. copy [`.oxfmtrc.json`](./.oxfmtrc.json) (does not support `extends`)

4. `.oxlintrc.json`

   ```jsonc
   {
     "extends": [
       "node_modules/@nihalgonsalves/esconfig/.oxlintrc.json",
       // optional:
       "node_modules/@nihalgonsalves/esconfig/.oxlintrc.react.json",
     ],
   }
   ```

5. `package.json`

   ```json
   {
     "scripts": {
       "build": "tsc",
       "lint": "oxlint",
       "format": "oxfmt",
       "format:check": "oxfmt --check"
     }
   }
   ```

6. Done! Don't forget to run `build`, `lint` and `format:check` in your CI workflow.

## Claude Code plugins

This repository is also a [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugin-marketplaces) (`esconfig`) with plugins that enforce the config above:

| Plugin       | What it does                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oxc-hooks`  | After each `Edit`/`Write`, formats the file with oxfmt, then lints it with oxlint and passes any warnings or errors to Claude                             |
| `oxlint-lsp` | oxlint language server (`pnpm exec oxlint --lsp`) for `.js`/`.jsx`/`.mjs`/`.cjs` only; TypeScript files are linted by `oxc-hooks` and served by `tsc-lsp` |
| `tsc-lsp`    | TypeScript 7 language server (`pnpm exec tsc --lsp --stdio`)                                                                                              |

Enable them in the repo's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "esconfig": {
      "source": { "source": "github", "repo": "nihalgonsalves/esconfig" }
    }
  },
  "enabledPlugins": {
    "oxc-hooks@esconfig": true,
    "oxlint-lsp@esconfig": true,
    "tsc-lsp@esconfig": true
  }
}
```
