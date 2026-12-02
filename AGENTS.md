# Agent Instructions for Axiom

This file instructs AI agents working on this codebase to run static analysis tools after making code changes.

## Required Checks After Every Edit

**Always run these commands after modifying any `.js` file:**

```bash
# 1. Lint and format check (Biome)
npm run lint

# 2. Type check (TypeScript --checkJs via JSDoc)
npm run typecheck

# 3. Combined check (runs both)
npm run check
```

## Tool Details

### Biome (`npm run lint` / `npm run format`)
- **Purpose**: Fast linting and formatting (Rust-based)
- **Config**: `biome.json`
- **Rules**: Enforces `const` over `let`, no `var`, no unused variables, single quotes, semicolons
- **Auto-fix**: `npm run format` applies fixes automatically
- **VS Code**: Runs on save via `biomejs.biome` formatter

### TypeScript Type Checking (`npm run typecheck`)
- **Purpose**: Validates JSDoc type annotations in `.js` files
- **Config**: `tsconfig.json` with `checkJs: true`, `noEmit: true`
- **No compilation**: Produces zero output, only reports type errors
- **Types**: Uses `@types/vscode` and `@types/node` from devDependencies

## Workflow for Agents

1. **Make code changes** to `.js` files
2. **Add/update JSDoc comments** for functions, parameters, return types
3. **Run `npm run check`** — must pass with zero errors
4. **If Biome warnings**: Run `npm run format` to auto-fix
5. **If TypeScript errors**: Fix JSDoc annotations or code logic
6. **Only then consider the task complete**

## Example JSDoc Patterns

```javascript
/**
 * Activates the extension.
 * @param {vscode.ExtensionContext} context - VS Code extension context
 * @returns {Promise<void>}
 */
async function activate(context) { ... }

/**
 * Registers a command.
 * @param {string} commandId - Command identifier (e.g., 'axiom.helloWorld')
 * @param {Function} callback - Command handler
 * @returns {vscode.Disposable}
 */
function registerCommand(commandId, callback) { ... }
```

## CI Integration

GitHub Actions runs `npm run check` on every PR. Failures block merge.

## No Exceptions

- **No skipping checks** — even for "small" changes
- **No `--force` or ignoring errors** — fix the root cause
- **No committing without `npm run check` passing**

This ensures code quality and prevents regressions in a codebase without a build step.
