// SPDX-License-Identifier: MIT
/**
 * @file arlingtonToJsonSchema.js
 * @description Compiles ISO 32000-2:2020 Arlington PDF DOM 12-column TSV grammar tables
 * into standards-compliant JSON Schema Draft 2020-12 (`https://json-schema.org/draft/2020-12/schema`)
 * or Draft-07 (`http://json-schema.org/draft-07/schema#`) schemas.
 *
 * Arlington TSV Columns (PDF Association Specification):
 *  0: Key | 1: Type | 2: SinceVersion | 3: DeprecatedIn | 4: Required | 5: IndirectReference
 *  6: Inheritable | 7: DefaultValue | 8: PossibleValues | 9: SpecialCase | 10: Link | 11: Note
 */

export const BUILTIN_ARLINGTON_GRAMMARS = {
  Catalog: [
    "Key\tType\tSinceVersion\tDeprecatedIn\tRequired\tIndirectReference\tInheritable\tDefaultValue\tPossibleValues\tSpecialCase\tLink\tNote",
    "Type\tname\t1.0\t\tTRUE\tFALSE\tFALSE\t\t[Catalog]\t\t\tMust be Catalog for the document catalog dictionary",
    "Version\tname\t1.4\t\tFALSE\tFALSE\tFALSE\t\t[1.0;1.1;1.2;1.3;1.4;1.5;1.6;1.7;2.0]\t\t\tOverrides PDF header version if later",
    "Pages\tdictionary\t1.0\t\tTRUE\tTRUE\tFALSE\t\t\t\t[PageTreeNode]\tPage tree root indirect reference",
    "Lang\tstring\t1.4\t\tFALSE\tFALSE\tFALSE\t\t\t\t\tBCP-47 natural language identifier (required for PDF/UA-1)",
    "MarkInfo\tdictionary\t1.4\t\tFALSE\tFALSE\tFALSE\t\t\t\t[MarkInfo]\tMarked-content accessibility dictionary",
    "StructTreeRoot\tdictionary\t1.3\t\tFALSE\tTRUE\tFALSE\t\t\t\t[StructTreeRoot]\tLogical structure tree root for Tagged PDF / ISO 14289",
    "ViewerPreferences\tdictionary\t1.2\t\tFALSE\tFALSE\tFALSE\t\t\t\t[ViewerPreferences]\tInteractive viewer display preferences",
    "Metadata\tstream\t1.4\t\tFALSE\tTRUE\tFALSE\t\t\t\t[Metadata]\tXMP metadata stream for catalog",
    "Outlines\tdictionary\t1.0\t\tFALSE\tTRUE\tFALSE\t\t\t\t[Outline]\tDocument outline hierarchy root",
    "AcroForm\tdictionary\t1.2\t\tFALSE\tFALSE\tFALSE\t\t\t\t[AcroForm]\tInteractive form dictionary",
    "PageLayout\tname\t1.0\t\tFALSE\tFALSE\tFALSE\tSinglePage\t[SinglePage;OneColumn;TwoColumnLeft;TwoColumnRight;TwoPageLeft;TwoPageRight]\t\t\tPage layout to be used when document is opened",
    "PageMode\tname\t1.0\t\tFALSE\tFALSE\tFALSE\tUseNone\t[UseNone;UseOutlines;UseThumbs;FullScreen;UseOC;UseAttachments]\t\t\tSpecifies how document shall be displayed when opened",
    "AA\tdictionary\t1.4\t2.0\tFALSE\tFALSE\tFALSE\t\t\t\t\tAdditional-actions dictionary (deprecated in PDF 2.0)",
  ].join("\n"),

  PageObject: [
    "Key\tType\tSinceVersion\tDeprecatedIn\tRequired\tIndirectReference\tInheritable\tDefaultValue\tPossibleValues\tSpecialCase\tLink\tNote",
    "Type\tname\t1.0\t\tTRUE\tFALSE\tFALSE\t\t[Page]\t\t\tMust be Page for a page object",
    "Parent\tdictionary\t1.0\t\tTRUE\tTRUE\tFALSE\t\t\t\t[PageTreeNode]\tImmediate parent page tree node",
    "MediaBox\trectangle\t1.0\t\tTRUE\tFALSE\tTRUE\t\t\t\t\tBoundaries of the physical medium [llx lly urx ury]",
    "CropBox\trectangle\t1.0\t\tFALSE\tFALSE\tTRUE\t\t\t\t\tVisible region of default user space",
    "Rotate\tinteger\t1.0\t\tFALSE\tFALSE\tTRUE\t0\t[0;90;180;270]\t\t\tClockwise rotation angle in multiples of 90",
    "Resources\tdictionary\t1.0\t\tTRUE\tFALSE\tTRUE\t\t\t\t[Resources]\tResource dictionary required by page content stream",
    "Contents\tstream;array\t1.0\t\tFALSE\tTRUE\tFALSE\t\t\t\t\tPage description content stream(s)",
    "Tabs\tname\t1.5\t\tFALSE\tFALSE\tFALSE\t\t[R;C;S;A;W]\t\t\tAnnotation tab order (S required by ISO 14289-1 PDF/UA)",
    "StructParents\tinteger\t1.3\t\tFALSE\tFALSE\tFALSE\t\t\t\t\tKey of page entries in structural parent tree",
    "UserUnit\tnumber\t1.6\t\tFALSE\tFALSE\tFALSE\t1.0\t\t\t\tPositive number giving size of default user space units",
    "CharProcs\tdictionary\t1.0\t2.0\tFALSE\tFALSE\tFALSE\t\t\t\t\tLegacy Type3 page entry deprecated in PDF 2.0",
  ].join("\n"),

  MarkInfo: [
    "Key\tType\tSinceVersion\tDeprecatedIn\tRequired\tIndirectReference\tInheritable\tDefaultValue\tPossibleValues\tSpecialCase\tLink\tNote",
    "Marked\tboolean\t1.4\t\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tTrue if document conforms to Tagged PDF conventions",
    "UserProperties\tboolean\t1.6\t\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tIndicates presence of structure elements with UserProperties",
    "Suspects\tboolean\t1.6\t2.0\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tTagging suspects flag (deprecated in PDF 2.0)",
  ].join("\n"),

  ViewerPreferences: [
    "Key\tType\tSinceVersion\tDeprecatedIn\tRequired\tIndirectReference\tInheritable\tDefaultValue\tPossibleValues\tSpecialCase\tLink\tNote",
    "HideToolbar\tboolean\t1.2\t\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tHide viewer toolbar when active",
    "HideMenubar\tboolean\t1.2\t\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tHide viewer menu bar when active",
    "DisplayDocTitle\tboolean\t1.4\t\tFALSE\tFALSE\tFALSE\tfalse\t\t\t\tDisplay dc:title instead of filename (required by PDF/UA-1)",
    "Direction\tname\t1.3\t\tFALSE\tFALSE\tFALSE\tL2R\t[L2R;R2L]\t\t\tPredominant reading order for pages",
    "Duplex\tname\t1.7\t\tFALSE\tFALSE\tFALSE\t\t[Simplex;DuplexFlipShortEdge;DuplexFlipLongEdge]\t\t\tPaper handling option for print dialog",
  ].join("\n"),
};

function stripBracketList(cell) {
  if (!cell) return [];
  const trimmed = cell.trim();
  const inner = trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1) : trimmed;
  return inner
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

function stripArlingtonFn(token) {
  // e.g. fn:SinceVersion(1.5,stream) -> stream
  const fnMatch = token.match(/^fn:[A-Za-z0-9_]+\([^,]+,\s*([^)]+)\)$/);
  return fnMatch ? fnMatch[1].trim() : token.trim();
}

function mapSingleArlingtonType(arlType, defsPrefix) {
  const clean = stripArlingtonFn(arlType).toLowerCase();
  switch (clean) {
    case "boolean":
      return { type: "boolean" };
    case "integer":
    case "bitmask":
      return { type: "integer" };
    case "number":
      return { type: "number" };
    case "string":
    case "string-ascii":
    case "string-byte":
    case "string-text":
    case "name":
      return { type: "string" };
    case "date":
      return { $ref: `${defsPrefix}/pdfDate` };
    case "rectangle":
      return { $ref: `${defsPrefix}/pdfRectangle` };
    case "matrix":
      return {
        type: "array",
        items: { type: "number" },
        minItems: 6,
        maxItems: 6,
      };
    case "array":
      return { type: "array" };
    case "dictionary":
    case "name-tree":
    case "number-tree":
      return { type: "object" };
    case "stream":
      return { $ref: `${defsPrefix}/pdfStream` };
    case "null":
      return { type: "null" };
    default:
      return {};
  }
}

function parseTypedPossibleValues(values, types) {
  const numericOnly = types.every((t) => t === "integer" || t === "number");
  return values.map((v) => {
    const clean = stripArlingtonFn(v);
    if (numericOnly && /^-?\d+(?:\.\d+)?$/.test(clean)) {
      return Number(clean);
    }
    if (clean === "true") return true;
    if (clean === "false") return false;
    return clean;
  });
}

/**
 * Compile an ISO 32000-2 Arlington TSV definition string into a JSON Schema document.
 *
 * @param {string} tsvText - 12-column tab-separated Arlington table
 * @param {Object} [options]
 * @param {string} [options.objectName="PdfObject"] - Arlington dictionary name
 * @param {"2020-12"|"draft-07"} [options.dialect="2020-12"] - Target JSON Schema dialect
 * @param {string} [options.baseId="https://utilvo.github.io/arlington-pdf-json-schema/schemas"]
 * @returns {Object} Compiled JSON Schema
 */
export function compileArlingtonTsvToJsonSchema(tsvText, options = {}) {
  if (typeof tsvText !== "string" || !tsvText.trim()) {
    throw new Error("Arlington TSV input must be a non-empty string.");
  }

  const objectName = options.objectName || "PdfObject";
  const dialect = options.dialect === "draft-07" ? "draft-07" : "2020-12";
  const baseId = (options.baseId || "https://utilvo.github.io/arlington-pdf-json-schema/schemas").replace(/\/$/, "");
  const defsKey = dialect === "2020-12" ? "$defs" : "definitions";
  const defsPrefix = `#/${defsKey}`;

  const lines = tsvText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error("Arlington TSV must include a header row and at least one key definition row.");
  }

  const headerCols = lines[0].split("\t").map((c) => c.trim());
  if (headerCols[0] !== "Key" || !headerCols.includes("Type")) {
    throw new Error(`Invalid Arlington TSV header: expected 'Key\\tType\\t...', received '${lines[0].slice(0, 40)}'.`);
  }

  const properties = {};
  const required = [];
  let wildcardAdditional = false;

  for (const rowLine of lines.slice(1)) {
    const cols = rowLine.split("\t");
    const key = (cols[0] || "").trim();
    if (!key) continue;

    if (key === "*") {
      wildcardAdditional = true;
      continue;
    }

    const rawTypes = (cols[1] || "string")
      .split(";")
      .map((t) => stripArlingtonFn(t).toLowerCase())
      .filter(Boolean);
    const sinceVersion = (cols[2] || "").trim();
    const deprecatedIn = (cols[3] || "").trim();
    const reqField = (cols[4] || "").trim();
    const indirectRef = (cols[5] || "").trim();
    const inheritable = (cols[6] || "").trim();
    const defaultVal = (cols[7] || "").trim();
    const possibleValsRaw = (cols[8] || "").trim();
    const linkRaw = (cols[10] || "").trim();
    const note = (cols[11] || "").trim();

    const mappedSchemas = rawTypes.map((t) => mapSingleArlingtonType(t, defsPrefix));
    let propSchema =
      mappedSchemas.length === 1
        ? { ...mappedSchemas[0] }
        : { oneOf: mappedSchemas };

    // Enum / const from PossibleValues
    const possibleTokens = stripBracketList(possibleValsRaw);
    if (possibleTokens.length > 0 && !possibleValsRaw.includes("; [")) {
      const enumVals = parseTypedPossibleValues(possibleTokens, rawTypes);
      if (enumVals.length === 1) {
        propSchema.const = enumVals[0];
      } else if (enumVals.length > 1) {
        propSchema.enum = enumVals;
      }
    }

    // Default value
    if (defaultVal && !defaultVal.startsWith("fn:") && !defaultVal.startsWith("[")) {
      if (defaultVal === "true") propSchema.default = true;
      else if (defaultVal === "false") propSchema.default = false;
      else if (/^-?\d+(?:\.\d+)?$/.test(defaultVal) && rawTypes.some((t) => t === "integer" || t === "number")) {
        propSchema.default = Number(defaultVal);
      } else {
        propSchema.default = defaultVal;
      }
    }

    // Draft 2020-12 native `deprecated` annotation (§9.3)
    if (deprecatedIn) {
      if (dialect === "2020-12") {
        propSchema.deprecated = true;
      }
      propSchema["x-pdf-deprecatedIn"] = deprecatedIn;
    }

    if (sinceVersion) {
      propSchema["x-pdf-sinceVersion"] = sinceVersion;
    }
    if (indirectRef === "TRUE" || indirectRef === "MUST") {
      propSchema["x-pdf-indirectReference"] = "required";
    }
    if (inheritable === "TRUE") {
      propSchema["x-pdf-inheritable"] = true;
    }

    const linkedTargets = stripBracketList(linkRaw).map(stripArlingtonFn);
    if (linkedTargets.length > 0) {
      propSchema["x-arlington-links"] = linkedTargets;
    }

    if (reqField === "TRUE") {
      required.push(key);
    } else if (reqField.startsWith("fn:")) {
      propSchema["x-arlington-requiredPredicate"] = reqField;
    }

    if (note) {
      propSchema.description = note;
    }

    properties[key] = propSchema;
  }

  const schemaDoc = {
    $schema:
      dialect === "2020-12"
        ? "https://json-schema.org/draft/2020-12/schema"
        : "http://json-schema.org/draft-07/schema#",
    $id: `${baseId}/${objectName}.schema.json`,
    title: `ISO 32000-2 Arlington PDF Object: ${objectName}`,
    description: `Compiled JSON Schema (${dialect}) from ISO 32000-2 Arlington PDF DOM grammar for '${objectName}'.`,
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: wildcardAdditional ? true : true,
    [defsKey]: {
      pdfRectangle: {
        description: "ISO 32000 rectangle array [llx, lly, urx, ury]",
        type: "array",
        ...(dialect === "2020-12"
          ? {
              prefixItems: [
                { type: "number" },
                { type: "number" },
                { type: "number" },
                { type: "number" },
              ],
              items: false,
            }
          : {
              items: { type: "number" },
            }),
        minItems: 4,
        maxItems: 4,
      },
      pdfDate: {
        description: "ISO 32000 §7.9.4 PDF date string D:YYYYMMDDHHmmSSOHH'mm'",
        type: "string",
        pattern: "^D:\\d{4}(\\d{2}(\\d{2}(\\d{2}(\\d{2}(\\d{2})?)?)?)?)?([+-Z].*)?$",
      },
      pdfStream: {
        description: "PDF stream dictionary metadata representation",
        type: "object",
        properties: {
          Length: { type: "integer", minimum: 0 },
          Filter: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] },
        },
        required: ["Length"],
      },
    },
  };

  return schemaDoc;
}
