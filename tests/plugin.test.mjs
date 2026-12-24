import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import registerPlugin, {
  apiRequest,
  DEFAULT_BASE_URL,
  getBaseUrl,
  normalizeBaseUrl,
} from "../src/index.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function createHarness(baseUrl) {
  const tools = new Map();
  registerPlugin({
    getConfig: () => (baseUrl !== undefined ? { baseUrl } : {}),
    registerTool: (tool) => tools.set(tool.name, tool),
  });
  return tools;
}

test("manifests match and export valid extension entry", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")
  );
  const plugin = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "openclaw.plugin.json"), "utf8")
  );
  assert.equal(pkg.version, plugin.version);
  assert.equal(plugin.configSchema.properties.baseUrl.default, DEFAULT_BASE_URL);
  assert.deepEqual(pkg.openclaw.extensions, ["./src/index.ts"]);
  for (const ext of pkg.openclaw.extensions) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, ext)), `missing ${ext}`);
  }
});

test("registers exact 3 tools and normalizes baseUrl", () => {
  const tools = createHarness("http://localhost:3001///");
  assert.deepEqual(
    [...tools.keys()],
    ["autoflow_run", "autoflow_list", "autoflow_plugins"]
  );
  assert.equal(normalizeBaseUrl("http://localhost:3001/"), "http://localhost:3001");
  assert.equal(normalizeBaseUrl("   "), DEFAULT_BASE_URL);
  assert.equal(
    getBaseUrl({
      getConfig: () => ({ baseUrl: "http://127.0.0.1:4000/" }),
      registerTool: () => {},
    }),
    "http://127.0.0.1:4000"
  );
});

test("HTTP contract against mock AutoFlow API", async (t) => {
  const received = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      received.push({
        method: req.method,
        url: req.url,
        body: raw ? JSON.parse(raw) : undefined,
      });

      if (req.method === "POST" && req.url === "/api/v1/runs/execute") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            run_id: "run-123",
            flow_name: "hello",
            status: "success",
            started_at: "2026-12-14T00:00:00Z",
            finished_at: "2026-12-14T00:00:01Z",
            duration_ms: 10,
            steps: [],
            hook_results: [],
          })
        );
        return;
      }
      if (req.method === "GET" && req.url === "/api/v1/runs") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify([
            {
              run_id: "run-123",
              flow_name: "hello",
              status: "success",
              started_at: "2026-12-14T00:00:00Z",
            },
          ])
        );
        return;
      }
      if (req.method === "GET" && req.url === "/api/v1/plugins") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            plugins: [{ name: "builtin", version: "0.1.0", description: "Core" }],
            actions: ["core.log"],
            checks: ["core.always_true"],
            errors: [],
            catalog: [],
          })
        );
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "not found" }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());

  const { port } = server.address();
  // Include trailing slash to verify normalization prevents '//api/v1/...'
  const tools = createHarness(`http://127.0.0.1:${port}/`);

  const runRes = await tools.get("autoflow_run").execute("1", {
    flowYaml: 'version: "1"\nname: hello\nsteps: []\n',
    input: { name: "Ada" },
    vars: null,
  });
  const parsedRun = JSON.parse(runRes.content[0].text);
  assert.equal(parsedRun.run_id, "run-123");
  assert.deepEqual(received[0], {
    method: "POST",
    url: "/api/v1/runs/execute",
    body: {
      flow_yaml: 'version: "1"\nname: hello\nsteps: []\n',
      input: { name: "Ada" },
      vars: {},
    },
  });

  await assert.rejects(
    () => tools.get("autoflow_run").execute("2", { flowYaml: "   " }),
    /flowYaml must be a non-empty string/
  );

  const listRes = await tools.get("autoflow_list").execute("3", {});
  const parsedList = JSON.parse(listRes.content[0].text);
  assert.equal(parsedList.length, 1);
  assert.equal(parsedList[0].run_id, "run-123");

  const pluginsRes = await tools.get("autoflow_plugins").execute("4", {});
  const parsedPlugins = JSON.parse(pluginsRes.content[0].text);
  assert.deepEqual(parsedPlugins.actions, ["core.log"]);
  assert.deepEqual(parsedPlugins.checks, ["core.always_true"]);
});

test("apiRequest aborts stalled requests on timeout", async (t) => {
  const pendingSockets = new Set();
  const server = http.createServer((_req, res) => {
    pendingSockets.add(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    for (const res of pendingSockets) {
      res.destroy();
    }
    server.close();
  });

  const { port } = server.address();
  await assert.rejects(
    () => apiRequest(`http://127.0.0.1:${port}`, "GET", "/api/v1/runs", undefined, 40),
    (err) => err?.name === "TimeoutError" || err?.name === "AbortError"
  );
});

test("SKILL.md autoflow_run example matches AutoFlow v1 FlowSpec structure", () => {
  const skill = fs.readFileSync(
    path.join(REPO_ROOT, "skills/autoflow/SKILL.md"),
    "utf8"
  );
  const match = skill.match(/```json\s*(\{[\s\S]*?"flowYaml"[\s\S]*?\})\s*```/);
  assert.ok(match, "Expected JSON flowYaml example in SKILL.md");
  const example = JSON.parse(match[1]);
  assert.equal(typeof example.flowYaml, "string");
  assert.match(example.flowYaml, /^version:\s*["']?1["']?/m);
  assert.match(example.flowYaml, /^name:\s*\S+/m);
  assert.match(example.flowYaml, /^\s*-\s+id:\s*\S+/m);
  assert.match(example.flowYaml, /action:\s*\n\s+type:\s*\S+/m);
  assert.doesNotMatch(example.flowYaml, /^\s+input:/m);
});

test("tracked files contain no machine-local host paths", () => {
  const tracked = execFileSync("git", ["ls-files"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  const forbidden = [
    "/" + "home" + "/" + "mcocdaa",
    "/" + "Users" + "/",
    "C:" + "\\" + "Users" + "\\",
  ];
  for (const rel of tracked) {
    const full = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(full) || fs.lstatSync(full).isSymbolicLink()) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const needle of forbidden) {
      assert.ok(
        !text.includes(needle),
        `Forbidden host path fragment in ${rel}`
      );
    }
  }
});
