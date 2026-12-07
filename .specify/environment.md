# Environment facts

Written by `ai-sdlc --init` from the QA image (`sdlc-qa-typescript`), the only place the code is ever run. The agents get
this file in their prompt. It describes the environment as it is; to change one of these facts, change the
environment (and run `--init` again after deleting this file), not just this text.

## Runtime
- Node.js 24.23.0. It runs the TypeScript files itself by erasing their types (type stripping): nothing is compiled,
  and syntax that cannot simply be erased (`enum`, `namespace`, constructor parameter properties) does not run.
  An `engines` constraint in `package.json` should allow Node 24.23 (e.g. `"node": ">=24.23"`).
- TypeScript 7.0.2 (`tsc`, type checking only, with `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`,
  `erasableSyntaxOnly`), Biome 2.6.10 (lint and format, with `biome.json`).
- npm packages in the image (the gate's own tools among them): @biomejs/biome@2.6.10, @openworkerai/harness-
  sdk@0.1.0-beta.6, @types/node@24.19.4, pdf-lib@1.17.1, typescript@7.0.2, unpdf@2.2.3.

## How the QA gate runs the code
- No `npm install` is run. The packages above are installed in the image, outside the project, and are the only ones
  the code can import; Node's built-in modules (`node:fs`, `node:path`, ...) are always there. A `package.json`
  dependency list may be part of the delivery (for the project's own users), but the gate never installs what it
  lists, and a `node_modules/` folder of the project is hidden from the gate.
- `package.json` sets `"type": "module"`: every `.ts` file is an ES module. Relative imports name the file with its
  `.ts` extension (`../src/calculator.ts`).
- Tests are the `*.test.ts` files under `tests/`; the gate runs them all with `node --test`, one file after the other.
- Before the checks, the engine formats `src/` and `tests/` with Biome and sorts their imports, so formatting never
  costs a round; everything else Biome or tsc reports is for the Coder to fix. tsc checks `src/` and `tests/`.
- There is no network, and every run starts from the committed files plus the agents' changes.
