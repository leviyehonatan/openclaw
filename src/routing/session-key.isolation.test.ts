import { describe, expect, it } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { buildAgentSessionKey, resolveAgentRoute } from "./resolve-route.js";

describe("cross-session isolation: session keys", () => {
  describe("per-peer DM scope", () => {
    const cfg: OpenClawConfig = {
      session: { dmScope: "per-peer" },
    };

    it("two different DM users on the same channel get different session keys", () => {
      const routeAlice = resolveAgentRoute({
        cfg,
        channel: "whatsapp",
        peer: { kind: "dm", id: "+15551111111" },
      });
      const routeBob = resolveAgentRoute({
        cfg,
        channel: "whatsapp",
        peer: { kind: "dm", id: "+15552222222" },
      });

      expect(routeAlice.sessionKey).not.toBe(routeBob.sessionKey);
      expect(routeAlice.sessionKey).toContain("+15551111111");
      expect(routeBob.sessionKey).toContain("+15552222222");
    });

    it("same user on two different channels gets different main session keys but same dm key part", () => {
      const routeTelegram = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "alice123" },
      });
      const routeDiscord = resolveAgentRoute({
        cfg,
        channel: "discord",
        peer: { kind: "dm", id: "alice123" },
      });

      // per-peer scope doesn't include channel, so keys are identical
      expect(routeTelegram.sessionKey).toBe(routeDiscord.sessionKey);
    });
  });

  describe("per-channel-peer DM scope", () => {
    const cfg: OpenClawConfig = {
      session: { dmScope: "per-channel-peer" },
    };

    it("two different users on same channel get different session keys", () => {
      const routeAlice = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "111111" },
      });
      const routeBob = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "222222" },
      });

      expect(routeAlice.sessionKey).not.toBe(routeBob.sessionKey);
    });

    it("same user on different channels gets different session keys", () => {
      const routeTelegram = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "alice123" },
      });
      const routeDiscord = resolveAgentRoute({
        cfg,
        channel: "discord",
        peer: { kind: "dm", id: "alice123" },
      });

      expect(routeTelegram.sessionKey).not.toBe(routeDiscord.sessionKey);
      expect(routeTelegram.sessionKey).toContain("telegram");
      expect(routeDiscord.sessionKey).toContain("discord");
    });
  });

  describe("main DM scope (shared session)", () => {
    const cfg: OpenClawConfig = {
      session: { dmScope: "main" },
    };

    it("all DM users share the same session key when dmScope is main", () => {
      const routeAlice = resolveAgentRoute({
        cfg,
        channel: "whatsapp",
        peer: { kind: "dm", id: "+15551111111" },
      });
      const routeBob = resolveAgentRoute({
        cfg,
        channel: "whatsapp",
        peer: { kind: "dm", id: "+15552222222" },
      });

      expect(routeAlice.sessionKey).toBe(routeBob.sessionKey);
      expect(routeAlice.sessionKey).toBe("agent:main:main");
    });
  });

  describe("group vs DM isolation", () => {
    const cfg: OpenClawConfig = {
      session: { dmScope: "per-channel-peer" },
    };

    it("group peer and DM peer on the same channel produce different keys", () => {
      const routeDm = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "12345" },
      });
      const routeGroup = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "group", id: "12345" },
      });

      expect(routeDm.sessionKey).not.toBe(routeGroup.sessionKey);
      expect(routeDm.sessionKey).toContain("dm");
      expect(routeGroup.sessionKey).toContain("group");
    });
  });

  describe("identity links merge sessions intentionally", () => {
    it("linked identities produce the same session key", () => {
      const cfg: OpenClawConfig = {
        session: {
          dmScope: "per-peer",
          identityLinks: {
            alice: ["telegram:111111", "discord:222222"],
          },
        },
      };

      const routeTelegram = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "111111" },
      });
      const routeDiscord = resolveAgentRoute({
        cfg,
        channel: "discord",
        peer: { kind: "dm", id: "222222" },
      });

      expect(routeTelegram.sessionKey).toBe(routeDiscord.sessionKey);
      expect(routeTelegram.sessionKey).toContain("alice");
    });

    it("non-linked identities remain separate even with identity links configured", () => {
      const cfg: OpenClawConfig = {
        session: {
          dmScope: "per-peer",
          identityLinks: {
            alice: ["telegram:111111"],
          },
        },
      };

      const routeAlice = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "111111" },
      });
      const routeBob = resolveAgentRoute({
        cfg,
        channel: "telegram",
        peer: { kind: "dm", id: "999999" },
      });

      expect(routeAlice.sessionKey).not.toBe(routeBob.sessionKey);
    });
  });

  describe("per-account-channel-peer DM scope", () => {
    const cfg: OpenClawConfig = {
      session: { dmScope: "per-account-channel-peer" },
    };

    it("same user on same channel but different accounts gets different session keys", () => {
      const routeAcctA = resolveAgentRoute({
        cfg,
        channel: "telegram",
        accountId: "personal",
        peer: { kind: "dm", id: "12345" },
      });
      const routeAcctB = resolveAgentRoute({
        cfg,
        channel: "telegram",
        accountId: "business",
        peer: { kind: "dm", id: "12345" },
      });

      expect(routeAcctA.sessionKey).not.toBe(routeAcctB.sessionKey);
      expect(routeAcctA.sessionKey).toContain("personal");
      expect(routeAcctB.sessionKey).toContain("business");
    });
  });

  describe("buildAgentSessionKey isolation", () => {
    it("produces unique keys for different peers", () => {
      const keyA = buildAgentSessionKey({
        agentId: "main",
        channel: "whatsapp",
        peer: { kind: "dm", id: "+1111" },
        dmScope: "per-peer",
      });
      const keyB = buildAgentSessionKey({
        agentId: "main",
        channel: "whatsapp",
        peer: { kind: "dm", id: "+2222" },
        dmScope: "per-peer",
      });

      expect(keyA).not.toBe(keyB);
    });

    it("different agents with same peer produce different keys", () => {
      const keyA = buildAgentSessionKey({
        agentId: "agent-a",
        channel: "whatsapp",
        peer: { kind: "dm", id: "+1111" },
        dmScope: "per-peer",
      });
      const keyB = buildAgentSessionKey({
        agentId: "agent-b",
        channel: "whatsapp",
        peer: { kind: "dm", id: "+1111" },
        dmScope: "per-peer",
      });

      expect(keyA).not.toBe(keyB);
      expect(keyA).toContain("agent-a");
      expect(keyB).toContain("agent-b");
    });
  });
});
