export enum SubFolder {
  Alternative = "alternative",
  Bios = "bios",
  Forbidden = "forbidden",
  Hardware = "hardware",
  Program = "program",
  RegionDuplicate = "region_duplicate",
  RegionForbidden = "region_forbidden",
  RegionVersion = "region_version",
  Unreleased = "unreleased",
}

export const FOLDERS = Object.values(SubFolder);

export function isValidFolder(value: string): value is SubFolder {
  return Object.values(SubFolder).includes(value as SubFolder);
}
