import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createLeanHostClient } from "@getpaseo/client/node/lean";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { renameTab } from "./shared/rename";

export default function contribute(server: PluginServerContext) {
  server.handle(renameTab, async ({ workspaceId, kind, id, title }, { paseo }) => {
    // Check ownership on the plugin's own host before using the Node SDK's rename methods.
    if (kind === "agent") {
      const result = await paseo.agents.ref(id).refresh();
      if (result?.agent.id !== id || result.agent.workspaceId !== workspaceId) return { saved: false };
    } else {
      const { entries } = await paseo.terminals.list({ workspaceId });
      if (!entries.some(t => t.id === id && t.workspaceId === workspaceId)) return { saved: false };
    }

    // The plugin's high-level handles lack updateAgent and renameTerminal in 0.21.5.
    const home = process.env.PASEO_HOME || join(homedir(), ".paseo");
    const { listen, serverId } = JSON.parse(await readFile(join(home, "paseo.pid"), "utf8"));
    if (!serverId || !/^127\.0\.0\.1:\d+$/.test(listen)) throw new Error("Local Paseo unavailable");
    const client = createLeanHostClient(listen, {
      clientId: randomUUID(), clientType: "cli", connectTimeoutMs: 5000, reconnect: { enabled: false },
    });
    try {
      await client.connect();
      if (client.getLastServerInfoMessage()?.serverId !== serverId) throw new Error("Paseo host changed");
      if (kind === "agent") {
        await client.updateAgent(id, { name: title });
      } else {
        const result = await client.renameTerminal({ terminalId: id, title });
        if (!result.success) throw new Error("Terminal rename rejected");
      }
      return { saved: true };
    } finally {
      await client.close();
    }
  });
  return () => {};
}
