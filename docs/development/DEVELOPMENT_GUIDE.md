# Development guide

Use PowerShell from the repository root. The foundation was prepared with Git 2.54.0.windows.1, Node.js 24.17.0, npm 11.13.0, Docker CLI 29.9.2 and Compose v5.6.1. VS Code was present. See [stack policy](../TECHNOLOGY_STACK.md) for version decisions.

```powershell
node --version
npm.cmd --version
npm.cmd pkg get name --workspaces
git status --short --branch
git diff --check
```

Phase 00 has dependency-free manifests. Application setup starts with the phase that introduces each component. Use the committed lockfile with `npm ci` once dependencies are introduced. Copy `.env.example` to an ignored `.env` only when needed and supply required values locally. Keep production secrets outside Git.
