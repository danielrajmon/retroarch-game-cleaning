import type { FileInfo } from "./GameList.ts";

export const VERSION_MAPPINGS: Record<string, number> = {
  "v1.0": 1.0,
  "v1.1": 1.1,
  "v1.2": 1.2,
  "v1.3": 1.3,
  "Rev A": 1.1,
  "Rev B": 1.2,
  "Rev C": 1.3,
  "Rev D": 1.4,
  "Rev 1": 1.1,
  "Rev 2": 1.2,
  "Rev 3": 1.3,
  "v1.0.1": 1.01,
};

export function processVersionProperties(fileMap: Map<string, FileInfo>): void {
  for (const fileInfo of fileMap.values()) {
    if (fileInfo.properties) {
      for (let i = fileInfo.properties.length - 1; i >= 0; i--) {
        const prop = fileInfo.properties[i];
        if (!prop) continue;

        for (const [versionStr, versionNum] of Object.entries(VERSION_MAPPINGS)) {
          if (prop.toLowerCase() === versionStr.toLowerCase()) {
            // Extract version for files that don't have a removal reason
            if (!fileInfo.removalReason) {
              fileInfo.version = versionNum;
            }
            // Remove version from properties regardless of removal reason
            fileInfo.properties.splice(i, 1);
            break;
          }
        }
      }
    }
  }
}
