import { afterEach, describe, expect, it, vi } from "vitest";

const fetchWithSsrFGuard = vi.hoisted(() => vi.fn());

vi.mock("../runtime-api.js", () => ({ fetchWithSsrFGuard }));

import { resolveNextcloudTalkRoomKind } from "./room-info.js";

afterEach(() => {
  fetchWithSsrFGuard.mockReset();
});

describe("nextcloud talk room info error bodies", () => {
  it("cancels an unread non-ok response before releasing the dispatcher", async () => {
    const response = new Response("upstream error", { status: 503 });
    const cancel = vi.spyOn(response.body!, "cancel");
    const release = vi.fn(async () => {});
    fetchWithSsrFGuard.mockResolvedValue({ response, release });

    await expect(
      resolveNextcloudTalkRoomKind({
        account: {
          accountId: "acct-error-body",
          baseUrl: "https://nc.example.com",
          config: {
            apiUser: "bot",
            apiPassword: "test-api-password",
          },
        } as never,
        roomToken: "test-room-token",
      }),
    ).resolves.toBeUndefined();

    expect(cancel).toHaveBeenCalledOnce();
    expect(release).toHaveBeenCalledOnce();
  });
});
