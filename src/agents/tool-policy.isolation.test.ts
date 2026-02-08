import { describe, expect, it } from "vitest";
import type { AnyAgentTool } from "./tools/common.js";
import { applyOwnerOnlyToolPolicy, isOwnerOnlyToolName } from "./tool-policy.js";

function createStubTool(name: string): AnyAgentTool {
  return {
    name,
    description: `${name} stub`,
    parameters: { type: "object", properties: {} },
    execute: async () => ({ content: [{ type: "text", text: "ok" }] }),
  } as unknown as AnyAgentTool;
}

describe("cross-session isolation: tool availability", () => {
  const regularTools = [
    createStubTool("exec"),
    createStubTool("read"),
    createStubTool("write"),
    createStubTool("message"),
  ];
  const ownerOnlyTools = [createStubTool("whatsapp_login")];
  const allTools = [...regularTools, ...ownerOnlyTools];

  it("identifies owner-only tool names", () => {
    expect(isOwnerOnlyToolName("whatsapp_login")).toBe(true);
    expect(isOwnerOnlyToolName("exec")).toBe(false);
    expect(isOwnerOnlyToolName("read")).toBe(false);
    expect(isOwnerOnlyToolName("message")).toBe(false);
  });

  it("removes owner-only tools for non-owner senders", () => {
    const filteredTools = applyOwnerOnlyToolPolicy(allTools, false);
    const toolNames = filteredTools.map((t) => t.name);

    expect(toolNames).not.toContain("whatsapp_login");
    expect(toolNames).toContain("exec");
    expect(toolNames).toContain("read");
    expect(toolNames).toContain("write");
    expect(toolNames).toContain("message");
  });

  it("keeps owner-only tools for owner senders", () => {
    const filteredTools = applyOwnerOnlyToolPolicy(allTools, true);
    const toolNames = filteredTools.map((t) => t.name);

    expect(toolNames).toContain("whatsapp_login");
    expect(toolNames).toContain("exec");
    expect(toolNames).toContain("read");
  });

  it("no state leakage across sequential calls with different owner status", () => {
    // First call: owner
    const ownerTools = applyOwnerOnlyToolPolicy(allTools, true);
    expect(ownerTools.map((t) => t.name)).toContain("whatsapp_login");

    // Second call: non-owner
    const nonOwnerTools = applyOwnerOnlyToolPolicy(allTools, false);
    expect(nonOwnerTools.map((t) => t.name)).not.toContain("whatsapp_login");

    // Third call: owner again — should still have the tool
    const ownerToolsAgain = applyOwnerOnlyToolPolicy(allTools, true);
    expect(ownerToolsAgain.map((t) => t.name)).toContain("whatsapp_login");

    // Verify original tool list is not mutated
    expect(allTools.map((t) => t.name)).toContain("whatsapp_login");
  });

  it("non-owner cannot execute owner-only tool even if somehow referenced", () => {
    const guardedTools = applyOwnerOnlyToolPolicy(allTools, false);

    // whatsapp_login should be completely removed (not just guarded)
    const loginTool = guardedTools.find((t) => t.name === "whatsapp_login");
    expect(loginTool).toBeUndefined();
  });

  it("regular tools are unmodified regardless of owner status", () => {
    const ownerFiltered = applyOwnerOnlyToolPolicy(allTools, true);
    const nonOwnerFiltered = applyOwnerOnlyToolPolicy(allTools, false);

    const ownerRegularNames = ownerFiltered
      .filter((t) => !isOwnerOnlyToolName(t.name))
      .map((t) => t.name)
      .sort();
    const nonOwnerRegularNames = nonOwnerFiltered
      .filter((t) => !isOwnerOnlyToolName(t.name))
      .map((t) => t.name)
      .sort();

    expect(ownerRegularNames).toEqual(nonOwnerRegularNames);
  });

  it("tool count differs between owner and non-owner by exactly the owner-only tool count", () => {
    const ownerFiltered = applyOwnerOnlyToolPolicy(allTools, true);
    const nonOwnerFiltered = applyOwnerOnlyToolPolicy(allTools, false);

    const ownerOnlyCount = allTools.filter((t) => isOwnerOnlyToolName(t.name)).length;
    expect(ownerFiltered.length - nonOwnerFiltered.length).toBe(ownerOnlyCount);
  });
});
