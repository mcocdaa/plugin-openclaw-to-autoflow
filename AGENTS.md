# AutoFlow OpenClaw Plugin — Notes for Coding Agents

Thin OpenClaw extension bridging OpenClaw agents to AutoFlow's `/api/v1/*` REST API.

## Parent / Superproject Check (Read First)

Directory-based rule loaders stop at `.git`. Before changing `FlowSpec` examples, `/api/v1/*` request/response contracts, or coordinating releases, check the umbrella repository via `git rev-parse --show-superproject-working-tree` and read the parent `AutoFlow/AGENTS.md` (and its `docs/README.md`).

## Layout

- `src/index.ts` — Plugin entry registering `autoflow_run`, `autoflow_list`, and `autoflow_plugins`.
- `openclaw.plugin.json` & `package.json` — Plugin manifests (keep `version` in sync).
- `skills/autoflow/SKILL.md` — Agent-facing usage contract (examples must satisfy AutoFlow v1 `FlowSpec` with `extra="forbid"`).
- `tests/plugin.test.mjs` — Zero-dependency contract & HTTP tests (`node:test`).
- `README.md` — Standalone installation, configuration, tool surface, and test reference.

## Invariants

- Default `baseUrl` is `http://localhost:3001` (matching AutoFlow `BACKEND_EXTERNAL_PORT`); always strip trailing slashes before joining paths.
- Request/response field names must match AutoFlow's real REST API:
  - `POST /api/v1/runs/execute` (`{ flow_yaml, input?, vars }`)
  - `GET /api/v1/runs` (`RunResult[]`: `run_id`, `flow_name`, `status`, `started_at`, `finished_at`, `duration_ms`, `steps`)
  - `GET /api/v1/plugins` (`{ plugins, actions, checks, errors, catalog }`)
- Keep zero runtime npm dependencies and zero host-local paths in tracked files.

## Verification

```bash
npm test
```
