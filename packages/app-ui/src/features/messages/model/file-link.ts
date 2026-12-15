import { t } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { getPlatform } from "@/platform";

export function isFileLink(href: string): boolean {
  return /^(?:file:\/\/)?\/(?!\/)/i.test(href);
}

export async function openFileLink(href: string): Promise<void> {
  const { openProjectFile } = getPlatform().files;
  if (openProjectFile && (await openProjectFile(href).catch(() => false))) return;
  toast.error(t("messages.projectFileUnavailable"), {
    action: {
      label: t("messages.copyPath"),
      onClick: async () => {
        try {
          const url = new URL(href, "file:///");
          await navigator.clipboard.writeText(decodeURIComponent(url.pathname));
          toast.success(t("messages.copied"));
        } catch {
          toast.error(t("common.copyFailed"));
        }
      },
    },
  });
}
