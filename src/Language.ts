import type { FileInfo } from "./GameList.ts";

export const VALID_LANGUAGES = new Set([
  "En,Fr,De",
  "En,Ja",
  "En,Fr,De,Es,It",
  "En,Fr,De,Es",
  "En",
  "En,Fr,Es,It,Sv",
  "En,Fr,De,Es,It,Sv",
  "En,Ko",
  "En,Fr,De,Es,Pt",
  "En,Fr,It",
  "En,Fr,De,It",
  "En,Fr,De,Es,Nl,Sv",
  "Es,Pt",
  "En,Ja,Fr,De",
  "En,De",
  "En,Fr,De,Es,It,Nl",
  "En,Fr",
  "En,Fr,Es,It",
  "En,Fr,Es",
  "En,Fr,De,Es,It,Nl,Sv",
  "En,Es",
  "Fr,It",
  "Fr,De",
  "En,Es,It",
  "En,Fr,De,Es,It,Nl,Sv,No,Da,Fi",
  "En,Fr,De,Es,It,Nl,Pt,Sv",
  "Es,It",
  "Fr,De,Nl",
  "En,Fr,De,Es,It,Nl,Pt",
  "En,Fr,De,Es,It,Nl,Sv,Da",
  "En,Fr,De,Es,It,Nl,Da",
  "En,De,Sv,Fi",
  "En,Fr,De,Es,It,Pt,Sv,No",
  "En,Es,Sv",
  "De",
  "Es",
  "Fr",
  "En,Fr,De,Nl",
  "En,Fr,De,It,Nl",
  "Fr,Nl",
  "En,Fr,De,Es,It,Nl,Pt,Sv,No,Da,Fi",
  "En,Fr,De,Es,It,Pt",
  "En,Fr,De,Es,It,Nl,Pt,Sv,Da",
  "En,Fr,De,Es,It,Nl,Ca",
  "En,Fr,De,Es,Sv",
  "En,Fr,Es,Pt",
  "En,De,Es,It",
  "En,Nl,Sv,No,Da",
  "Fr,De,Es",
  "En,Ja,Fr,De,Es",
  "En,Fr,De,Es,It,Nl,Pt,Sv,No,Da",
  "En,Ja,Fr,De,Es,Zh",
  "En,Fr,De,Es,Nl",
  "En,Fr,De,It,Nl,Sv",
  "En,Ja,Fr,De,Es,It",
  "En,Fr,De,Es+En,Fr,De,Es,It,Nl",
  "En,Fr,De,Da+En,De",
  "En+En,Ja,Fr,De,Es",
  "En+En,Fr,De,Es,It,Nl,Sv,Da",
  "En+En,Es,It,Sv,Da",
  "Es,It+En,Es,It,Sv,Da",
  "Fr,Nl+Fr,De,Nl",
  "En,Fr,De,Es,It+En",
  "En,Fr,De+En",
  "En,Ja,Fr,De,Es+En,Ja,Fr,De,Es,It",
  "En,Ja,Fr,De,Es,It+En,Ja,Fr,De,Es",
  "En,Ja,Fr,De,Es,It+En",
  "En,Fr,De+En,Fr,De,Es",
  "En+En,Fr,De",
  "En,Fr,De,Es,It,Nl,Sv,Da+En",
  "En,Fr,De,Es,It,Nl+En,Fr,De,Es,Nl",
  "En,Fr,De,Es,It,Sv+En,Fr,De,Es,It",
  "En,Fr,De+En,Fr,De,Es,It",
  "En+En+En,Fr,De",
  "Ja",
  "En,Fr,De,Es,It,Da",
  "En,Fr,Es,Nl",
  "En,Fr,De,Es,It,Sv,No,Da,Fi",
  "En,Fr,De,Es,It,Nl,Pt,Sv,No,Da,Fi,Pl",
  "En,Sv,No,Da,Fi",
  "En,Fr,De,Es,It,Nl,Pt,Da",
  "En,Fr,De,Es,It,Nl+En,Fr,De,Es,It",
  "En,Fr,De,Es,It,Nl+En,Fr,De,Es,It,Nl,Sv,No,Da,Fi",
  "En,No,Da",
  "En-US,En-GB,Fr,De,Es,It",
  "En,Es,It,Sv"
]);

export function processLanguageProperties(fileMap: Map<string, FileInfo>): void {
  for (const fileInfo of fileMap.values()) {
    if (fileInfo.properties) {
      for (let i = fileInfo.properties.length - 1; i >= 0; i--) {
        const prop = fileInfo.properties[i];
        if (!prop) continue;

        if (VALID_LANGUAGES.has(prop)) {
          // Extract language for files that don't have a removal reason
          if (!fileInfo.removalReason) {
            const langCodes = prop.split(',').map(code => code.trim());
            fileInfo.language = langCodes;
          }
          // Remove language from properties regardless of removal reason
          fileInfo.properties.splice(i, 1);
          break;
        }
      }
    }
  }
}
