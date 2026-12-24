# AutoFlow OpenClaw Plugin

Zero-dependency OpenClaw extension that bridges OpenClaw agents to the AutoFlow REST API (`/api/v1/*`).

## Installation

Register this repository directory as an OpenClaw plugin (entry point `./src/index.ts`, declared in `package.json` and `openclaw.plugin.json`). No `npm install` step is required at runtime; Node.js >= 22.6 with native TypeScript stripping is used directly.

## Configuration

Set `baseUrl` in the OpenClaw plugin configuration (defaults to `http://localhost:3001`, matching AutoFlow's `BACKEND_EXTERNAL_PORT`; trailing slashes are stripped automatically):

```json
{
  "baseUrl": "http://localhost:3001"
}
```

## Registered Tools

| Tool | Method & Endpoint | Purpose |
| --- | --- | --- |
| `autoflow_run` | `POST /api/v1/runs/execute` | Execute a v1 `FlowSpec` YAML workflow with optional `input` and `vars` (120 s timeout). |
| `autoflow_list` | `GET /api/v1/runs` | List historical `RunResult` execution records (30 s timeout). |
| `autoflow_plugins` | `GET /api/v1/plugins` | Query registered AutoFlow plugins, actions, checks, load errors, and catalog metadata (30 s timeout). |

See [skills/autoflow/SKILL.md](skills/autoflow/SKILL.md) for agent-facing parameter schemas and v1 `FlowSpec` examples.

## Testing

```bash
npm test
```
