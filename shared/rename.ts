import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const renameTab = defineRpc({
  name: "tab.rename",
  input: z.object({
    workspaceId: z.string().min(1),
    kind: z.enum(["agent", "terminal"]),
    id: z.string().min(1),
    title: z.string().trim().min(1),
  }),
  output: z.object({ saved: z.boolean() }),
});
