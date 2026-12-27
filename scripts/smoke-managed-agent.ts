import fs from "node:fs";
import path from "node:path";
import { ensureWebSearchAgent, runWebSearchTurn } from "../src/lib/sarvam/managed-agents";

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  console.log("=== Sarvam Managed Agents Web Search Smoke Test ===");
  const agent = await ensureWebSearchAgent();
  console.log(`AGENT_ID=${agent.agentId} (model=${agent.model}, version=${agent.version})`);

  const turn = await runWebSearchTurn(
    "Search the web for India's official National Scholarship Portal website URL and briefly explain what students can do there in 2 short lines. Cite the exact source URL."
  );
  console.log("\nCONVERSATION_ID=", turn.conversationId);
  console.log("\nLIVE ANSWER:\n" + turn.text);
  console.log("\nCITATIONS:", JSON.stringify(turn.citations, null, 2));
}

main().catch((err) => {
  console.error("SMOKE_ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
