// SPDX-License-Identifier: MIT
/**
 * @file pdfDomToJsonExtractor.js
 * @description Extracts top-level ISO 32000 PDF dictionaries (Catalog, first PageObject,
 * MarkInfo, ViewerPreferences) from raw PDF bytes into a structured JSON representation
 * ready for validation against compiled Arlington Draft 2020-12 JSON Schemas.
 */

function decodeLatin1(bytes) {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("latin1").decode(bytes);
  }
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

/**
 * Extract normalized Catalog & PageObject JSON dictionaries from an in-memory PDF buffer.
 * @param {Uint8Array} bytes
 * @returns {{ pdfHeaderVersion: string, Catalog: Object, PageObject: Object }}
 */
export function extractPdfDomDictionaries(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16) {
    throw new Error("Expected non-empty Uint8Array containing a PDF byte stream.");
  }
  const raw = decodeLatin1(bytes);
  const hdr = raw.slice(0, 64).match(/%PDF-(\d+\.\d+)/);
  if (!hdr) {
    throw new Error("Missing %PDF-x.y header.");
  }

  // Extract Catalog dictionary properties
  const catalog = {
    Type: "Catalog",
    Pages: { Type: "Pages" },
  };

  const verMatch = raw.match(/\/Type\s*\/Catalog[\s\S]{0,400}?\/Version\s*\/(\d+\.\d+)/);
  if (verMatch) catalog.Version = verMatch[1];

  const langMatch = raw.match(/\/Lang\s*\(\s*([^)]+)\s*\)/);
  if (langMatch) catalog.Lang = langMatch[1].trim();

  const layoutMatch = raw.match(/\/PageLayout\s*\/([A-Za-z0-9]+)/);
  if (layoutMatch) catalog.PageLayout = layoutMatch[1];

  const modeMatch = raw.match(/\/PageMode\s*\/([A-Za-z0-9]+)/);
  if (modeMatch) catalog.PageMode = modeMatch[1];

  if (/\/MarkInfo\b/.test(raw)) {
    catalog.MarkInfo = {
      Marked: /\/Marked\s+true\b/i.test(raw),
    };
  }

  if (/\/ViewerPreferences\b/.test(raw)) {
    catalog.ViewerPreferences = {
      DisplayDocTitle: /\/DisplayDocTitle\s+true\b/i.test(raw),
    };
  }

  if (/\/StructTreeRoot\b/.test(raw)) {
    catalog.StructTreeRoot = { Type: "StructTreeRoot" };
  }

  // Extract first PageObject dictionary
  const mediaMatch = raw.match(/\/MediaBox\s*\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]/);
  const rotateMatch = raw.match(/\/Rotate\s+(-?\d+)/);
  const tabsMatch = raw.match(/\/Tabs\s*\/([A-Za-z])/);

  const pageObj = {
    Type: "Page",
    Parent: { Type: "Pages" },
    MediaBox: mediaMatch
      ? [Number(mediaMatch[1]), Number(mediaMatch[2]), Number(mediaMatch[3]), Number(mediaMatch[4])]
      : [0, 0, 612, 792],
    Resources: {},
    ...(rotateMatch ? { Rotate: Number(rotateMatch[1]) } : {}),
    ...(tabsMatch ? { Tabs: tabsMatch[1] } : {}),
  };

  return {
    pdfHeaderVersion: hdr[1],
    Catalog: catalog,
    PageObject: pageObj,
  };
}
