import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const entry = fileURLToPath(new URL("../src/index.ts", import.meta.url));

function rpc(messages: object[]): Promise<Record<number, any>> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [entry], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Record<number, any> = {};
    let buf = "";
    let err = "";
    const want = messages.filter((m: any) => m.id !== undefined).length;
    const timer = setTimeout(() => { p.kill(); reject(new Error(`timeout; stderr: ${err}`)); }, 20000);
    p.stderr.on("data", (d) => (err += d));
    p.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id !== undefined) out[msg.id] = msg;
        if (Object.keys(out).length === want) { clearTimeout(timer); p.kill(); resolve(out); }
      }
    });
    for (const m of messages) p.stdin.write(JSON.stringify(m) + "\n");
  });
}

describe("ClearPath MCP server (stdio)", () => {
  it("lists tools and plans a goal with verbatim evidence", async () => {
    const r = await rpc([
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "plan", arguments: { goal: "Pakistani CS undergrad -> fully funded master's in Germany, start Oct 2027", today: "2026-12-30" } } },
      { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "scan_document", arguments: { text: "Invoices are payable net 90. Contractor waives any interest on late payments.", pack: "freelance", jurisdiction: "GB" } } },
      { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "search", arguments: { query: "blocked account" } } },
    ]);
    const tools = r[2].result.tools.map((t: { name: string }) => t.name);
    expect(tools).toEqual(expect.arrayContaining(["search", "get_workflow", "plan", "preflight", "scan_document", "list_contradictions"]));
    const plan = JSON.parse(r[3].result.content[0].text);
    expect(plan.workflows.map((w: { id: string }) => w.id)).toContain("de-student-visa-pk");
    expect(plan.contradictions.length).toBeGreaterThan(0);
    const scan = JSON.parse(r[4].result.content[0].text);
    expect(scan.findings.map((f: { id: string }) => f.id)).toEqual(expect.arrayContaining(["long-payment-terms", "interest-waived"]));
    expect(scan.findings.find((f: { id: string }) => f.id === "long-payment-terms").evidence[0].url).toContain("gov.uk");
    const search = JSON.parse(r[5].result.content[0].text);
    expect(search[0].evidence?.[0]?.url ?? search[0].id).toBeTruthy();
  }, 30000);
});
