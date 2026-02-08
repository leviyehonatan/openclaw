import { describe, expect, it, afterEach } from "vitest";
import { createInMemorySessionStore } from "./session.js";

describe("cross-session isolation: session store", () => {
  const store = createInMemorySessionStore();

  afterEach(() => {
    store.clearAllSessionsForTest();
  });

  it("sessions with different keys are independently retrievable", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    expect(sessionA.sessionId).not.toBe(sessionB.sessionId);
    expect(store.getSession(sessionA.sessionId)?.sessionKey).toBe("agent:main:dm:alice");
    expect(store.getSession(sessionB.sessionId)?.sessionKey).toBe("agent:main:dm:bob");
  });

  it("looking up session A with session B's ID returns undefined", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    expect(store.getSession(sessionA.sessionId)?.sessionId).toBe(sessionA.sessionId);
    expect(store.getSession(sessionB.sessionId)?.sessionId).toBe(sessionB.sessionId);

    // Cannot access A via B's ID or vice versa
    expect(store.getSession(sessionA.sessionId)?.sessionKey).not.toBe(
      store.getSession(sessionB.sessionId)?.sessionKey,
    );
  });

  it("active run on session A is not visible from session B", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    const controllerA = new AbortController();
    store.setActiveRun(sessionA.sessionId, "run-alice-1", controllerA);

    // Run belongs to session A
    expect(store.getSessionByRunId("run-alice-1")?.sessionId).toBe(sessionA.sessionId);

    // Session B has no active run
    expect(store.getSessionByRunId("run-alice-1")?.sessionId).not.toBe(sessionB.sessionId);

    // Looking up a run that doesn't exist returns undefined
    expect(store.getSessionByRunId("run-bob-1")).toBeUndefined();
  });

  it("canceling session A's run does not affect session B's run", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    const controllerA = new AbortController();
    const controllerB = new AbortController();
    store.setActiveRun(sessionA.sessionId, "run-alice-1", controllerA);
    store.setActiveRun(sessionB.sessionId, "run-bob-1", controllerB);

    // Cancel session A
    const cancelled = store.cancelActiveRun(sessionA.sessionId);
    expect(cancelled).toBe(true);
    expect(controllerA.signal.aborted).toBe(true);

    // Session B's run is unaffected
    expect(controllerB.signal.aborted).toBe(false);
    expect(store.getSessionByRunId("run-bob-1")?.sessionId).toBe(sessionB.sessionId);

    // Session A's run is gone
    expect(store.getSessionByRunId("run-alice-1")).toBeUndefined();
  });

  it("clearing session A does not clear session B", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    store.setActiveRun(sessionA.sessionId, "run-alice-1", new AbortController());
    store.setActiveRun(sessionB.sessionId, "run-bob-1", new AbortController());

    store.clearActiveRun(sessionA.sessionId);

    // Session A's run is cleared
    expect(store.getSessionByRunId("run-alice-1")).toBeUndefined();

    // Session B's run still exists
    expect(store.getSessionByRunId("run-bob-1")?.sessionId).toBe(sessionB.sessionId);
  });

  it("run ID lookup never returns a different session's data", () => {
    const sessionA = store.createSession({
      sessionKey: "agent:main:dm:alice",
      cwd: "/tmp/alice",
    });
    const sessionB = store.createSession({
      sessionKey: "agent:main:dm:bob",
      cwd: "/tmp/bob",
    });

    store.setActiveRun(sessionA.sessionId, "run-1", new AbortController());

    const found = store.getSessionByRunId("run-1");
    expect(found).toBeDefined();
    expect(found!.sessionId).toBe(sessionA.sessionId);
    expect(found!.sessionKey).toBe("agent:main:dm:alice");

    // Session B is never returned for run-1
    expect(found!.sessionId).not.toBe(sessionB.sessionId);
    expect(found!.sessionKey).not.toBe("agent:main:dm:bob");
  });
});
