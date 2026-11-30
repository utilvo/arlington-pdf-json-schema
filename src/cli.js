#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * @file cli.js
 * @description Command-line interface for arlington-pdf-json-schema:
 *  - compile-tsv: Compiles ISO 32000-2 Arlington TSV into JSON Schema Draft 2020-12 / Draft-07
 *  - validate: Validates JSON instances against Draft 2020-12 schemas (flag / basic output)
 *  - migrate: Upgrades legacy Draft-04 / Draft-07 schemas to Draft 2020-12
 *  - audit-pdf: Extracts PDF Catalog & PageObject dictionaries and validates against Arlington schemas
 */

import fs from "node:fs";
import path from "node:path";
import {
  BUILTIN_ARLINGTON_GRAMMARS,
  compileArlingtonTsvToJsonSchema,
} from "./compiler/arlingtonToJsonSchema.js";
import {
  validateJsonSchema,
  migrateAndLintToDraft202012,
} from "./validator/draft2020Validator.js";
import { extractPdfDomDictionaries } from "./extractor/pdfDomToJsonExtractor.js";

function usage() {
  console.log(`
arlington-pdf-json-schema v1.0.0 — ISO 32000-2 Arlington Model-to-Schema Compiler & Draft 2020-12 Validator

Usage:
  arlington-pdf-json-schema compile-tsv <table.tsv|--builtin Catalog|PageObject|MarkInfo|ViewerPreferences> [--dialect 2020-12|draft-07]
  arlington-pdf-json-schema validate <schema.json> <instance.json> [--output flag|basic]
  arlington-pdf-json-schema migrate <legacy-schema.json>
  arlington-pdf-json-schema audit-pdf <document.pdf>
`);
}

const [, , cmd, ...args] = process.argv;

if (cmd === "compile-tsv") {
  const bIdx = args.indexOf("--builtin");
  const dIdx = args.indexOf("--dialect");
  const dialect = dIdx !== -1 ? args[dIdx + 1] : "2020-12";
  let tsv = "";
  let objectName = "PdfObject";

  if (bIdx !== -1 && args[bIdx + 1]) {
    objectName = args[bIdx + 1];
    tsv = BUILTIN_ARLINGTON_GRAMMARS[objectName];
    if (!tsv) {
      console.error(`Unknown built-in Arlington object '${objectName}'.`);
      process.exit(1);
    }
  } else if (args[0] && !args[0].startsWith("--")) {
    const filePath = path.resolve(args[0]);
    objectName = path.basename(filePath, path.extname(filePath));
    tsv = fs.readFileSync(filePath, "utf8");
  } else {
    usage();
    process.exit(1);
  }
  const compiled = compileArlingtonTsvToJsonSchema(tsv, { objectName, dialect });
  console.log(JSON.stringify(compiled, null, 2));
} else if (cmd === "validate") {
  const [schemaFile, instanceFile] = args.filter((a) => !a.startsWith("--"));
  if (!schemaFile || !instanceFile) {
    usage();
    process.exit(1);
  }
  const oIdx = args.indexOf("--output");
  const outputFormat = oIdx !== -1 ? args[oIdx + 1] : "basic";
  const schema = JSON.parse(fs.readFileSync(path.resolve(schemaFile), "utf8"));
  const instance = JSON.parse(fs.readFileSync(path.resolve(instanceFile), "utf8"));
  const result = validateJsonSchema(instance, schema, { outputFormat });
  console.log(JSON.stringify(result, null, 2));
  if (!result.valid) process.exit(1);
} else if (cmd === "migrate") {
  const target = args[0];
  if (!target) {
    usage();
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(path.resolve(target), "utf8"));
  const { migratedSchema, lintNotes } = migrateAndLintToDraft202012(raw);
  console.log(JSON.stringify({ migratedSchema, lintNotes }, null, 2));
} else if (cmd === "audit-pdf") {
  const target = args[0];
  if (!target) {
    usage();
    process.exit(1);
  }
  const bytes = new Uint8Array(fs.readFileSync(path.resolve(target)));
  const dom = extractPdfDomDictionaries(bytes);
  const catalogSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.Catalog, { objectName: "Catalog" });
  const pageSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.PageObject, { objectName: "PageObject" });
  const catRes = validateJsonSchema(dom.Catalog, catalogSchema);
  const pageRes = validateJsonSchema(dom.PageObject, pageSchema);
  console.log(JSON.stringify({ file: path.basename(target), pdfHeaderVersion: dom.pdfHeaderVersion, catalogValidation: catRes, pageObjectValidation: pageRes }, null, 2));
  if (!catRes.valid || !pageRes.valid) process.exit(1);
} else {
  usage();
}
