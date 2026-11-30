// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";

import {
  BUILTIN_ARLINGTON_GRAMMARS,
  compileArlingtonTsvToJsonSchema,
} from "../src/compiler/arlingtonToJsonSchema.js";
import {
  validateJsonSchema,
  migrateAndLintToDraft202012,
} from "../src/validator/draft2020Validator.js";
import { extractPdfDomDictionaries } from "../src/extractor/pdfDomToJsonExtractor.js";

test("Compiles ISO 32000-2 Arlington TSV into valid JSON Schema Draft 2020-12 with $defs, prefixItems, and deprecated", () => {
  const catalogSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.Catalog, {
    objectName: "Catalog",
    dialect: "2020-12",
  });

  assert.equal(catalogSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.deepEqual(catalogSchema.required, ["Type", "Pages"]);
  assert.equal(catalogSchema.properties.Type.const, "Catalog");
  assert.ok(catalogSchema.properties.Version.enum.includes("2.0"));
  assert.equal(catalogSchema.properties.AA.deprecated, true);
  assert.equal(catalogSchema.$defs.pdfRectangle.prefixItems.length, 4);
  assert.equal(catalogSchema.$defs.pdfRectangle.items, false);
});

test("Validates Draft 2020-12 schemas with RFC 6901 JSON Pointers in basic and flag output formats", () => {
  const pageSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.PageObject, {
    objectName: "PageObject",
  });

  const validPage = {
    Type: "Page",
    Parent: { Type: "Pages" },
    MediaBox: [0, 0, 595.28, 841.89],
    Rotate: 90,
    Resources: {},
    Tabs: "S",
  };
  assert.deepEqual(validateJsonSchema(validPage, pageSchema, { outputFormat: "flag" }), { valid: true });

  const invalidPage = {
    Type: "NotAPage",
    MediaBox: [0, 0, "bad", 841.89, 999],
    Rotate: 45,
  };
  const basic = validateJsonSchema(invalidPage, pageSchema, { outputFormat: "basic" });
  assert.equal(basic.valid, false);
  assert.ok(basic.errors.some((e) => e.keywordLocation === "#/required"));
  assert.ok(basic.errors.some((e) => e.instanceLocation === "/Type" && e.keywordLocation === "#/properties/Type/const"));
  assert.ok(basic.errors.some((e) => e.instanceLocation === "/Rotate" && e.keywordLocation === "#/properties/Rotate/enum"));
  assert.ok(basic.errors.some((e) => e.instanceLocation === "/MediaBox/2"));
});

test("Migrates Draft-04 / Draft-07 schemas (id, definitions, boolean exclusiveMinimum, tuple items, dependencies) to 2020-12", () => {
  const legacy = {
    $schema: "http://json-schema.org/draft-04/schema#",
    id: "https://example.com/rect.json",
    definitions: {
      pos: { type: "number", minimum: 0, exclusiveMinimum: true },
    },
    type: "object",
    properties: {
      box: {
        type: "array",
        items: [{ $ref: "#/definitions/pos" }, { type: "number" }],
        additionalItems: false,
      },
    },
    dependencies: {
      crop: ["box"],
    },
  };

  const { migratedSchema, lintNotes } = migrateAndLintToDraft202012(legacy);
  assert.equal(migratedSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(migratedSchema.$id, "https://example.com/rect.json");
  assert.equal(migratedSchema.$defs.pos.exclusiveMinimum, 0);
  assert.equal(migratedSchema.$defs.pos.minimum, undefined);
  assert.equal(migratedSchema.properties.box.prefixItems[0].$ref, "#/$defs/pos");
  assert.equal(migratedSchema.properties.box.items, false);
  assert.deepEqual(migratedSchema.dependentRequired, { crop: ["box"] });
  assert.ok(lintNotes.length >= 4);
});

test("Extracts PDF Catalog & PageObject dictionaries from raw PDF bytes and validates against Arlington schemas", () => {
  const pdfBytes = new TextEncoder().encode(`%PDF-1.7
1 0 obj << /Type /Catalog /Version /1.7 /Pages 2 0 R /Lang (en-GB) /MarkInfo << /Marked true >> >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Rotate 0 /Tabs /S >> endobj
%%EOF`);

  const dom = extractPdfDomDictionaries(pdfBytes);
  const catSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.Catalog, { objectName: "Catalog" });
  const pageSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.PageObject, { objectName: "PageObject" });

  assert.equal(validateJsonSchema(dom.Catalog, catSchema).valid, true);
  assert.equal(validateJsonSchema(dom.PageObject, pageSchema).valid, true);
});
