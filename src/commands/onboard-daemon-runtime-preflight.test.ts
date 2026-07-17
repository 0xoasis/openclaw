import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { RuntimeEnv } from "../runtime.js";
import { withOpenClawTestState } from "../test-utils/openclaw-test-state.js";
import { setupWizardCommand } from "./onboard.js";

const isSystemdUserServiceAvailable = vi.hoisted(() => vi.fn(async () => false));

vi.mock("../daemon/systemd.js", async (importActual) => ({
  ...(await importActual<typeof import("../daemon/systemd.js")>()),
  isSystemdUserServiceAvailable,
}));

function makeRuntime(): RuntimeEnv {
  return {
    log: vi.fn(),
    error: vi.fn(),
    exit: vi.fn() as unknown as RuntimeEnv["exit"],
  };
}

describe("setupWizardCommand daemon runtime preflight", () => {
  it("preserves existing Linux state when an explicit daemon runtime is invalid", async () => {
    await withOpenClawTestState({ label: "onboard-daemon-runtime-preflight" }, async (state) => {
      const existingConfig = {
        agents: { defaults: { workspace: state.workspaceDir } },
        gateway: { mode: "local" },
      };
      const credentialsPath = await state.writeText("credentials/provider-token", "credential");
      const sessionPath = await state.writeText(
        "agents/main/sessions/session.jsonl",
        '{"type":"message"}\n',
      );
      const workspaceSentinelPath = path.join(state.workspaceDir, "sentinel.txt");
      await fs.writeFile(workspaceSentinelPath, "workspace", "utf8");
      await state.writeConfig(existingConfig);
      const runtime = makeRuntime();
      const platformSpy = vi.spyOn(process, "platform", "get").mockReturnValue("linux");

      try {
        await setupWizardCommand(
          {
            workspace: state.workspaceDir,
            reset: true,
            nonInteractive: true,
            acceptRisk: true,
            mode: "local",
            authChoice: "skip",
            installDaemon: true,
            daemonRuntime: "bun" as never,
            skipBootstrap: true,
            skipHealth: true,
            skipHooks: true,
            skipSkills: true,
          },
          runtime,
        );
      } finally {
        platformSpy.mockRestore();
      }

      expect(runtime.error).toHaveBeenCalledWith(
        'Invalid --daemon-runtime. Use "node"; Bun lacks the required node:sqlite API.',
      );
      expect(runtime.exit).toHaveBeenCalledWith(1);
      expect(isSystemdUserServiceAvailable).not.toHaveBeenCalled();
      await expect(fs.readFile(state.configPath, "utf8")).resolves.toBe(
        `${JSON.stringify(existingConfig, null, 2)}\n`,
      );
      await expect(fs.readFile(credentialsPath, "utf8")).resolves.toBe("credential");
      await expect(fs.readFile(sessionPath, "utf8")).resolves.toBe('{"type":"message"}\n');
      await expect(fs.readFile(workspaceSentinelPath, "utf8")).resolves.toBe("workspace");
    });
  });
});
