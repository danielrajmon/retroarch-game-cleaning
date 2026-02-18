export const REGIONS = {
  "USA": "US",
  "Japan": "JP",
  "Europe": "EU",
  "World": "WW",
  "Brazil": "BR",
  "Portugal": "PT",
  "China": "CN",
  "Korea": "KR",
  "Taiwan": "TW",
  "France": "FR",
  "Germany": "DE",
  "Spain": "ES",
  "Sweden": "SE",
  "Australia": "AU",
  "Asia": "AS",
  "Italy": "IT",
  "Unknown": "??",
  "Canada": "CA",
  "Netherlands": "NL",
  "Hong Kong": "HK",
  "Denmark": "DK",
  "Greece": "GR",
  "Russia": "RU",
  "United Kingdom": "UK",
  "Argentina": "AR",
  "Mexico": "MX",
  "Scandinavia": "SC",
  "Latin America": "LA",
} as const;

export function getRegionPreference(region: string, preferenceOrder: readonly string[]): number {
  const parts = region.split(/[,&]/).map(part => part.trim()); // Split by comma OR ampersand
  const regionCodes = new Set(parts.map(part => REGIONS[part as ValidRegion]).filter(Boolean));

  if (regionCodes.size === 0) return -1;

  // Find the strongest (most preferred) region in the set
  // Loop from most preferred (index 0) to least preferred
  let bestRegionScore = -1;
  for (let i = 0; i < preferenceOrder.length; i++) {
    if (regionCodes.has(preferenceOrder[i]! as any)) {
      bestRegionScore = preferenceOrder.length - 1 - i;
      break; // Found the strongest region, stop searching
    }
  }

  if (bestRegionScore === -1) return -1;

  // Scale the base score and subtract region count as tiebreaker
  // Files with fewer regions (more specific) are preferred over multi-region releases
  // Scale by 100 to ensure region count doesn't affect primary preference
  return bestRegionScore * 100 - regionCodes.size;
}

export type ValidRegion = keyof typeof REGIONS;
export const VALID_REGIONS = Object.keys(REGIONS) as ValidRegion[];

export function getRegionCode(region: string): string {
  const parts = region.split(',').map(part => part.trim());

  for (const part of parts) {
    const code = REGIONS[part as ValidRegion];
    if (code) return code;
  }

  return "??";
}

export function getRegionFlag(region: string): string {
  const parts = region.split(',').map(part => part.trim());
  return parts.map(part => REGIONS[part as ValidRegion] || part).join(' ');
}

export function getBestRegionCode(region: string, preferenceOrder: readonly string[]): string {
  const parts = region.split(/[,&]/).map(part => part.trim());
  const regionCodes = parts.map(part => REGIONS[part as ValidRegion]).filter(Boolean);

  if (regionCodes.length === 0) return "??";

  // Find the highest preference region in this file
  // Loop from most preferred (index 0) to least preferred
  for (let i = 0; i < preferenceOrder.length; i++) {
    if (regionCodes.includes(preferenceOrder[i]! as any)) {
      return preferenceOrder[i]!;
    }
  }

  // If no match in preference order, return first valid region
  return regionCodes[0]!;
}

export function isValidRegion(region: string, filename?: string): boolean {
  const parts = region.split(',').map(part => part.trim());

  for (const part of parts) {
    const isValid = Object.keys(REGIONS).includes(part);

    if (!isValid) {
      const fileInfo = filename ? ` in file: ${filename}` : '';
      throw new Error(`Unknown region: "${part}". Add it to REGIONS in Regions.ts${fileInfo}`);
    }
  }

  return true;
}
