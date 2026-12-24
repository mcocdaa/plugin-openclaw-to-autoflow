/**
 * AutoFlow OpenClaw Plugin
 * Registers 3 agent tools for AutoFlow workflow automation.
 */

export const DEFAULT_BASE_URL = "http://localhost:3001";
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
export const DEFAULT_RUN_TIMEOUT_MS = 120_000;

export interface PluginLogger {
  info?: (msg: string) => void;
  warn?: (msg: string) => void;
  error?: (msg: string) => void;
}

export interface PluginToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (id: string, params: Record<string, unknown>) => Promise<{
    content: Array<{ type: "text"; text: string }>;
  }>;
}

export interface OpenClawPluginApi {
  logger?: PluginLogger;
  getConfig?: () => { baseUrl?: string } | undefined;
  registerTool: (tool: PluginToolDefinition) => void;
}

/**
 * Normalize base URL by trimming whitespace and stripping trailing slashes.
 */
export function normalizeBaseUrl(raw?: string | null): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) {
    return DEFAULT_BASE_URL;
  }
  return trimmed.replace(/\/+$/, "") || DEFAULT_BASE_URL;
}

/**
 * HTTP request helper for the AutoFlow REST API.
 */
export async function apiRequest(
  baseUrl: string,
  method: string,
  path: string,
  body?: object,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<unknown> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${normalizeBaseUrl(baseUrl)}${normalizedPath}`;
  const options: RequestInit = {
    method,
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`AutoFlow API error ${response.status}: ${errorText}`);
  }
  return response.json();
}

/**
 * Resolve baseUrl from OpenClaw plugin config.
 */
export function getBaseUrl(api: OpenClawPluginApi): string {
  try {
    const cfg = api.getConfig?.() || {};
    return normalizeBaseUrl(cfg.baseUrl);
  } catch {
    return DEFAULT_BASE_URL;
  }
}

/**
 * Plugin entry point - standard OpenClaw format.
 */
export default function registerAutoFlowPlugin(api: OpenClawPluginApi): void {
  api.logger?.info?.("[autoflow] AutoFlow plugin loading...");

  // Tool 1: autoflow_run - Execute a Flow
  api.registerTool({
    name: "autoflow_run",
    description:
      "Execute an AutoFlow workflow by providing a v1 FlowSpec YAML definition. Returns the RunResult JSON with run_id, flow_name, status, steps, and hook_results.",
    parameters: {
      type: "object",
      properties: {
        flowYaml: {
          type: "string",
          description: "AutoFlow v1 FlowSpec YAML definition (required)",
        },
        input: {
          description: "Optional input payload passed to the flow",
        },
        vars: {
          type: "object",
          description: "Optional variables dictionary injected into the flow context",
        },
      },
      required: ["flowYaml"],
    },
    async execute(_id: string, params: Record<string, unknown> = {}) {
      const baseUrl = getBaseUrl(api);
      const flowYaml = params.flowYaml;
      if (typeof flowYaml !== "string" || !flowYaml.trim()) {
        throw new Error("flowYaml must be a non-empty string");
      }
      const rawVars = params.vars;
      const vars =
        rawVars && typeof rawVars === "object" && !Array.isArray(rawVars)
          ? (rawVars as Record<string, unknown>)
          : {};

      const payload: Record<string, unknown> = {
        flow_yaml: flowYaml,
        vars,
      };
      if (params.input !== undefined) {
        payload.input = params.input;
      }

      const result = await apiRequest(
        baseUrl,
        "POST",
        "/api/v1/runs/execute",
        payload,
        DEFAULT_RUN_TIMEOUT_MS
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result),
          },
        ],
      };
    },
  });

  // Tool 2: autoflow_list - List run records
  api.registerTool({
    name: "autoflow_list",
    description:
      "List AutoFlow workflow execution records. Returns an array of RunResult objects containing run_id, flow_name, status, started_at, finished_at, duration_ms, and steps.",
    parameters: {
      type: "object",
      properties: {},
    },
    async execute() {
      const baseUrl = getBaseUrl(api);
      const result = await apiRequest(baseUrl, "GET", "/api/v1/runs");

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result),
          },
        ],
      };
    },
  });

  // Tool 3: autoflow_plugins - Query available plugins
  api.registerTool({
    name: "autoflow_plugins",
    description:
      "Query registered AutoFlow plugins, actions, checks, load errors, and self-describing catalog metadata.",
    parameters: {
      type: "object",
      properties: {},
    },
    async execute() {
      const baseUrl = getBaseUrl(api);
      const result = await apiRequest(baseUrl, "GET", "/api/v1/plugins");

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result),
          },
        ],
      };
    },
  });

  api.logger?.info?.("[autoflow] AutoFlow plugin loaded: 3 tools registered");
}
