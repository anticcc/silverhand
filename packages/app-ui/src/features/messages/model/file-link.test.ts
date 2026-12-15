import { afterEach, expect, it, vi } from "vitest";
import { toast } from "@/lib/toast";
import { openFileLink } from "./file-link";

const files = vi.hoisted(() => ({ openProjectFile: vi.fn<(href: string) => Promise<boolean>>() }));
vi.mock("@/platform", () => ({ getPlatform: () => ({ files }) }));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("forwards the complete destination and stays quiet on success", async () => {
  files.openProjectFile.mockResolvedValueOnce(true);
  await openFileLink("/test/report.html#section");
  expect(files.openProjectFile).toHaveBeenCalledWith("/test/report.html#section");
  expect(toast.error).not.toHaveBeenCalled();
});

it("offers a copyable filesystem path on refusal without writing the clipboard on click", async () => {
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  files.openProjectFile.mockResolvedValueOnce(false);
  await openFileLink("file:///test/my%20report.html#section");
  expect(writeText).not.toHaveBeenCalled();
  const action = vi.mocked(toast.error).mock.calls[0]?.[1]?.action;
  await action?.onClick({ preventDefault: vi.fn() });
  expect(writeText).toHaveBeenCalledWith("/test/my report.html");
});

it("reports an IPC rejection instead of dropping the click", async () => {
  files.openProjectFile.mockRejectedValueOnce(new Error("unavailable"));
  await openFileLink("/test/image.png");
  expect(toast.error).toHaveBeenCalledOnce();
});
