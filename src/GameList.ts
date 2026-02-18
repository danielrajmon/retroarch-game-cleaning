import { access, readdir, readFile } from "node:fs/promises";
import { dirname, parse, resolve } from "node:path";
import { isValidRegion, VALID_REGIONS } from "./Regions.ts";
import { SubFolder } from "./SubFolder.ts";

type PlatformConfig = {
  exclusionRules: Array<{ pattern: string; reason: string; folder: SubFolder }>;
  explicitlyAddGames?: string[];
  folder: string;
  forbiddenLanguages: string[];
  forbiddenRegions: string[];
  ignoredProperties: string[];
  notLanguages: string[];
  notRegions: string[];
  platformName: string;
  platormName?: string;
  preferredProperties: string[];
  regionPreferenceOrder: string[];
  skippedFiles: string[];
};

const REQUIRED_PLATFORM_KEYS: Array<keyof PlatformConfig> = [
  "exclusionRules",
  "folder",
  "forbiddenLanguages",
  "forbiddenRegions",
  "ignoredProperties",
  "notLanguages",
  "notRegions",
  "platformName",
  "preferredProperties",
  "regionPreferenceOrder",
  "skippedFiles",
];

export interface FileInfo {
  name: string;
  accepted?: number;
  title?: string;
  region?: string;
  version?: number;
  language?: string[];
  properties?: string[];
  ignored?: string[];
  removalReason?: string;
  destinationSubDir?: SubFolder;
  preferredPropertyCount?: number;
}

export class GameList {
  private settingsPath: string;

  public constructor(settingsPath = resolve(process.cwd(), "settings.json")) {
    this.settingsPath = settingsPath;
  }

  public async loadPlatform(platformId: string) {
    const settings = await this.readSettings();
    const platform = settings.platforms[platformId];

    if (!platform) {
      throw new Error(`Platform "${platformId}" not found in settings.json`);
    }

    return platform;
  }

  public async getAllPlatforms() {
    const settings = await this.readSettings();
    const platforms: Array<{ id: string; name: string }> = [];

    for (const [id, platform] of Object.entries(settings.platforms)) {
      try {
        await access(platform.folder);
        platforms.push({
          id,
          name: platform.platformName ?? platform.platormName ?? id,
        });
      } catch {
        console.warn(`⚠️  Skipping ${id}: folder missing (${platform.folder})`);
      }
    }

    return platforms;
  }

  public async readDirectoryFiles(
    folderPath: string,
    exclusionRules?: Array<{ pattern: string; reason: string; folder: SubFolder }>,
    notLanguages?: string[],
    notRegions?: string[],
    explicitlyAddGames?: string[]
  ) {
    const entries = await readdir(folderPath, { withFileTypes: true });
    const fileMap = new Map<string, FileInfo>();
    const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
    const explicitlyAdded = new Set((explicitlyAddGames ?? []).map(normalizeName));

    for (const entry of entries) {
      if (entry.isFile()) {
        const isExplicit = explicitlyAdded.has(normalizeName(entry.name));
        // Check exclusion rules first, before region extraction
        let excluded = false;
        if (exclusionRules && !isExplicit) {
          for (const rule of exclusionRules) {
            if (entry.name.includes(rule.pattern)) {
              fileMap.set(entry.name, {
                name: entry.name,
                removalReason: rule.reason,
                destinationSubDir: rule.folder
              });
              excluded = true;
              break;
            }
          }
        }

        // Only extract region for non-excluded files
        if (!excluded) {
          const region = this.extractRegion(entry.name, notLanguages, notRegions);
          if (!region) {
            throw new Error(`Could not determine region for file: ${entry.name}`);
          }
          const title = this.extractTitle(entry.name);
          const fileInfo: FileInfo = {
            name: entry.name,
            title,
            region
          };
          if (isExplicit) {
            fileInfo.accepted = 1;
          }
          fileMap.set(entry.name, fileInfo);
        }
      }
    }

    return fileMap;
  }

  public parsePropertiesForFiles(fileMap: Map<string, FileInfo>, notLanguages?: string[], notRegions?: string[]): void {
    for (const [filename, fileInfo] of fileMap.entries()) {
      // Parse properties for all files so we can clean up recognized properties later
      fileInfo.properties = this.parseAllProperties(filename);
      // Remove region from properties since we already extracted it
      if (fileInfo.region) {
        const index = fileInfo.properties.indexOf(fileInfo.region);
        if (index > -1) {
          fileInfo.properties.splice(index, 1);
        }
      }
      // Keep notLanguages and notRegions as visible properties
    }
  }

  private parseAllProperties(filename: string): string[] {
    // Find all parenthetical and square bracket content
    const matches = Array.from(filename.matchAll(/(\(([^)]+)\)|\[([^\]]+)\])/g));
    return matches
      .map(match => {
        // Return just the content without parentheses/brackets
        return match[2] ?? match[3]; // match[2] is () content, match[3] is [] content
      })
      .filter((value): value is string => value !== undefined);
  }

  private extractTitle(filename: string): string {
    // Everything before the first parenthesis is the title
    const titleMatch = filename.match(/^(.+?)\s*\(/);
    if (titleMatch && titleMatch[1] !== undefined) {
      return titleMatch[1].trim();
    }
    // If no parenthesis, use entire name minus extension
    return filename.replace(/\.[^.]+$/, '');
  }

  private extractRegion(filename: string, notLanguages?: string[], notRegions?: string[]): string | undefined {
    // Iterate through properties to find the first valid region, skipping notLanguages and notRegions
    const properties = this.parseAllProperties(filename);

    if (properties.length === 0) {
      return undefined;
    }

    for (const property of properties) {
      // Skip if this property is in notLanguages or notRegions
      if (notLanguages?.includes(property) || notRegions?.includes(property)) {
        continue;
      }

      // Try to validate this property as a region
      try {
        isValidRegion(property, filename);
        return property;
      } catch {
        // Not a valid region, continue to next property
        continue;
      }
    }

    return undefined;
  }

  private async readSettings() {
    const content = await readFile(this.settingsPath, "utf-8");
    const settings = JSON.parse(content) as { platforms: string[] };
    const settingsDir = dirname(this.settingsPath);
    const platforms: Record<string, PlatformConfig> = {};

    for (const platformFile of settings.platforms ?? []) {
      const platformPath = resolve(settingsDir, platformFile);
      const platformContent = await readFile(platformPath, "utf-8");
      const platformData = JSON.parse(platformContent) as PlatformConfig & { id?: string };

      for (const key of REQUIRED_PLATFORM_KEYS) {
        if (!(key in platformData)) {
          throw new Error(`Missing "${key}" in ${platformFile}`);
        }
      }
      const platformId = platformData.id ?? parse(platformPath).name;

      if (platforms[platformId]) {
        throw new Error(`Duplicate platform id "${platformId}" in ${platformFile}`);
      }

      const { id, ...platformConfig } = platformData;
      platforms[platformId] = platformConfig;
    }

    return { platforms };
  }
}
