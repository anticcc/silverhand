import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { IpcMain, IpcMainInvokeEvent } from "electron";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerSurfaceIpcHandlers } from "./surface-ipc.js";

const openExternal = vi.hoisted(() => vi.fn(async (_url: string) => {}));
vi.mock("electron", () => ({ shell: { openExternal } }));
vi.mock("../shell/menu-bar.js", () => ({ setMenuBarUnread: vi.fn() }));

let root: string;
let project: string;
let host: string | null;
const handlers = new Map<string, Parameters<IpcMain["handle"]>[1]>();
function invoke(href: string, channel = "shell:openProjectFile") {
  return handlers.get(channel)?.({} as IpcMainInvokeEvent, href);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "chat-link-")));
  host = "local";
  project = join(root, "computers/local/agents/abc/project-files");
  mkdirSync(project, { recursive: true });
  handlers.clear();
  registerSurfaceIpcHandlers(
    {
      handle: (name, handler) => handlers.set(name, handler),
      on: vi.fn(),
    },
    () => (host ? join(root, "computers", host, "agents") : null),
  );
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  openExternal.mockClear();
});

it("opens a local image and preserves an HTML anchor, including escaped filenames", async () => {
  const image = join(project, "原 图.png");
  const report = join(project, "report.html");
  writeFileSync(image, "");
  writeFileSync(report, "");
  expect(await invoke(encodeURI(image))).toBe(true);
  expect(await invoke(pathToFileURL(report).href + "#W0815")).toBe(true);
  expect(openExternal.mock.calls).toEqual([
    [pathToFileURL(image).href],
    [pathToFileURL(report).href + "#W0815"],
  ]);
});

it("rejects missing, non-project, unsafe, symlinked and other-computer targets", async () => {
  const image = join(project, "image.png");
  const outside = join(root, "private.png");
  writeFileSync(image, "");
  writeFileSync(outside, "");
  writeFileSync(join(project, "run.command"), "");
  mkdirSync(join(project, "dir.png"));
  symlinkSync(outside, join(project, "alias.png"));
  symlinkSync(root, join(project, "linked"));
  for (const href of [
    outside,
    join(project, "missing.png"),
    join(project, "run.command"),
    join(project, "dir.png"),
    join(project, "alias.png"),
    join(project, "linked/private.png"),
    "file://server" + image,
    "/" + image,
    "https://example.org",
    "relative.png",
    "%zz",
    image + "?x",
  ]) {
    expect(await invoke(href), href).toBe(false);
  }
  host = "remote";
  expect(await invoke(image)).toBe(false);
  host = null;
  expect(await invoke(image)).toBe(false);
  expect(openExternal).not.toHaveBeenCalled();
});

it("reports an OS open failure without leaking an exception to the renderer", async () => {
  const image = join(project, "image.png");
  writeFileSync(image, "");
  openExternal.mockRejectedValueOnce(new Error("No associated application"));
  expect(await invoke(image)).toBe(false);
});

it("keeps the generic external opener HTTP(S)-only", async () => {
  await invoke("file:///tmp/test.png", "shell:openExternal");
  await invoke("https://example.org", "shell:openExternal");
  expect(openExternal.mock.calls).toEqual([["https://example.org"]]);
});
