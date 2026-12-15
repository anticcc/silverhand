import { realpath, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isSafeOpenExtension } from "@silverhand/shared";

/** A message can name any path. Only open viewer documents in this computer's
 * agent project files. Never pass the authored URL directly to the OS. */
export async function openProjectFile(
  href: unknown,
  agentsRoot: string | null,
  open: (url: string) => Promise<void>,
): Promise<boolean> {
  if (!agentsRoot || typeof href !== "string" || !/^(?:file:\/\/)?\/(?!\/)/i.test(href)) {
    return false;
  }
  try {
    const url = new URL(href, "file:///");
    if (url.protocol !== "file:" || url.host || url.search) return false;
    const path = fileURLToPath(url);
    const [agent, folder, ...parts] = relative(agentsRoot, path).split(sep);
    if (
      !agent ||
      !/^[\w-]+$/.test(agent) ||
      folder !== "project-files" ||
      !parts.length ||
      !isSafeOpenExtension(path)
    ) {
      return false;
    }

    // A symlink inside the project (including the project directory itself)
    // cannot redirect a click outside it or change the file type.
    const canonical = await realpath(path);
    if (
      canonical !== join(await realpath(agentsRoot), agent, folder, ...parts) ||
      !(await stat(canonical)).isFile()
    ) {
      return false;
    }

    const target = pathToFileURL(canonical);
    target.hash = url.hash;
    await open(target.href);
    return true;
  } catch {
    // Missing files, malformed URLs and OS failures all offer the same
    // recovery in the renderer without disclosing filesystem errors.
    return false;
  }
}
