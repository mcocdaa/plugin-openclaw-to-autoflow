# AutoFlow Skill

桥接 AutoFlow 流程自动化引擎，让 OpenClaw Agent 能够执行和查询确定性工作流（Trigger → Action → Check）。

## 概述

AutoFlow 通过严格的 v1 `FlowSpec` YAML（`extra="forbid"`）定义流程步骤、动作（Actions）与后置断言（Checks）。此插件提供 3 个工具与 AutoFlow REST API 交互。

## 工具

### 1. `autoflow_run`

调用 `POST /api/v1/runs/execute` 执行一个 AutoFlow 工作流。

**参数：**
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `flowYaml` | `string` | ✅ | AutoFlow v1 FlowSpec YAML 定义（必须含 `version`、`name`、`steps`，每步含 `id` 与 `action: { type, params }`） |
| `input` | `any` | ❌ | 传递给 Flow 的初始输入数据（`{{input}}`） |
| `vars` | `object` | ❌ | 注入 Flow 上下文的变量字典（`{{vars.*}}`） |

**返回值：** `RunResult` JSON，包含 `run_id`、`flow_name`、`status`（`success` / `failed` / `running`）、`started_at`、`finished_at`、`duration_ms`、`steps`、`hook_results`、`error`。

**示例：**
```json
{
  "flowYaml": "version: \"1\"\nname: hello\nsteps:\n  - id: greet\n    name: Greet\n    action:\n      type: core.log\n      params:\n        message: \"Hello, {{input.name}}!\"\n    check:\n      type: core.always_true\n",
  "input": { "name": "John" },
  "vars": { "debug": true }
}
```

### 2. `autoflow_list`

调用 `GET /api/v1/runs` 列出所有历史工作流执行记录。

**参数：** 无

**返回值：** `RunResult[]` 数组，包含每条运行的 `run_id`、`flow_name`、`status`、`started_at`、`finished_at`、`duration_ms`、`steps`。

**示例：**
```json
{}
```

### 3. `autoflow_plugins`

调用 `GET /api/v1/plugins` 查询 AutoFlow 已注册的插件、可用动作、检查项与自描述组件目录。

**参数：** 无

**返回值：**
- `plugins`: 已注册的插件列表（`name`, `version`, `description`, `description_en`）
- `actions`: 可用的动作类型列表（如 `core.log`, `core.sleep`）
- `checks`: 可用的检查类型列表（如 `core.always_true`, `core.assert_truthy`）
- `errors`: 插件加载错误列表
- `catalog`: 动态组件目录元数据（含 `label`, `desc`, `category`, `kind`, `defaultParams`）

**示例：**
```json
{}
```

## 配置

插件通过 `baseUrl` 指定 AutoFlow API 地址（默认 `http://localhost:3001`，与 AutoFlow `BACKEND_EXTERNAL_PORT` 一致）：

```json
{
  "baseUrl": "http://localhost:3001"
}
```
