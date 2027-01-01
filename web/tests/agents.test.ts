// Unit tests for the AI helper list. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { agentByKey, AGENTS, usesRules } from "../src/lib/ai/agents.ts";

test("helpers that call no AI model say so, and keep their switch", () => {
  for (const key of ["cod_risk", "move_in"]) {
    const a = agentByKey(key)!;
    assert.ok(usesRules(a), key);
    assert.equal(a.status, "ai", `${key} is still switched on the AI permissions page`);
    assert.ok(a.modes.includes("off"), key);
  }
  assert.deepEqual(AGENTS.filter((a) => a.status === "ai" && !usesRules(a)).map((a) => a.key), ["order_encoder", "ask_verity", "chat_responder"]);
});
