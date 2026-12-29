import { readdirSync, readlinkSync } from "node:fs";

export function openVaultFds(root: string): string[] {
  return readdirSync("/proc/self/fd").flatMap(fd => {
    let target: string;
    try { target = readlinkSync(`/proc/self/fd/${fd}`); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; // readdir's own FD
      throw error;
    }
    return target === root || target.startsWith(`${root}/`) ? [target] : [];
  });
}
