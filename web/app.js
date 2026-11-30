// SPDX-License-Identifier: MIT
import {
  BUILTIN_ARLINGTON_GRAMMARS,
  compileArlingtonTsvToJsonSchema,
} from "../src/compiler/arlingtonToJsonSchema.js";
import {
  validateJsonSchema,
  migrateAndLintToDraft202012,
} from "../src/validator/draft2020Validator.js";
import { extractPdfDomDictionaries } from "../src/extractor/pdfDomToJsonExtractor.js";

function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/schema+json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

document.addEventListener("DOMContentLoaded", () => {
  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      document.querySelectorAll(".tab-panel").forEach((p) => {
        p.hidden = p.id !== `panel-${btn.dataset.tab}`;
      });
    });
  });

  // --- TAB 1: Arlington TSV -> JSON Schema Draft 2020-12 Compiler ---
  const tsvInput = document.getElementById("tsv-input");
  const objSelect = document.getElementById("arlington-preset");
  const dialectSelect = document.getElementById("dialect-select");
  const compiledOutput = document.getElementById("compiled-schema-output");
  let latestCompiled = null;

  function runCompile() {
    try {
      const objectName = objSelect.value === "Custom" ? "CustomPdfObject" : objSelect.value;
      latestCompiled = compileArlingtonTsvToJsonSchema(tsvInput.value, {
        objectName,
        dialect: dialectSelect.value,
      });
      compiledOutput.textContent = JSON.stringify(latestCompiled, null, 2);
      document.getElementById("val-schema-input").value = JSON.stringify(latestCompiled, null, 2);
    } catch (err) {
      compiledOutput.textContent = `Compilation Error: ${err.message}`;
    }
  }

  objSelect.addEventListener("change", () => {
    if (BUILTIN_ARLINGTON_GRAMMARS[objSelect.value]) {
      tsvInput.value = BUILTIN_ARLINGTON_GRAMMARS[objSelect.value];
      runCompile();
    }
  });
  dialectSelect.addEventListener("change", runCompile);
  document.getElementById("btn-compile").addEventListener("click", runCompile);
  document.getElementById("btn-download-schema").addEventListener("click", () => {
    if (latestCompiled) downloadJson(latestCompiled, `${objSelect.value || "arlington"}.schema.json`);
  });

  // --- TAB 2: Draft 2020-12 Validator & Live PDF Auditor ---
  const valSchemaInput = document.getElementById("val-schema-input");
  const valInstanceInput = document.getElementById("val-instance-input");
  const valOutputFormat = document.getElementById("val-output-format");
  const valStatus = document.getElementById("val-status");
  const valResultPre = document.getElementById("val-result-pre");

  valInstanceInput.value = JSON.stringify(
    {
      Type: "Catalog",
      Version: "1.7",
      Pages: { Type: "Pages" },
      Lang: "en-US",
      PageLayout: "SinglePage",
      MarkInfo: { Marked: true },
    },
    null,
    2
  );

  function runValidation() {
    try {
      const schema = JSON.parse(valSchemaInput.value);
      const instance = JSON.parse(valInstanceInput.value);
      const res = validateJsonSchema(instance, schema, { outputFormat: valOutputFormat.value });
      valStatus.hidden = false;
      valStatus.className = `status-banner ${res.valid ? "status-pass" : "status-fail"}`;
      valStatus.textContent = res.valid
        ? "VALID — Instance conforms to JSON Schema Draft 2020-12."
        : `INVALID — ${res.errors ? res.errors.length : 1} validation error(s) reported.`;
      valResultPre.textContent = JSON.stringify(res, null, 2);
    } catch (err) {
      valStatus.hidden = false;
      valStatus.className = "status-banner status-fail";
      valStatus.textContent = `JSON Parse Error: ${err.message}`;
    }
  }

  document.getElementById("btn-validate").addEventListener("click", runValidation);
  document.getElementById("btn-load-invalid").addEventListener("click", () => {
    valInstanceInput.value = JSON.stringify(
      {
        Type: "WrongRootType",
        Version: "9.9",
        PageLayout: "UnsupportedLayout",
      },
      null,
      2
    );
    runValidation();
  });

  const pdfFileInput = document.getElementById("pdf-file-input");
  document.getElementById("btn-upload-pdf").addEventListener("click", () => pdfFileInput.click());
  pdfFileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const dom = extractPdfDomDictionaries(bytes);
    const catSchema = compileArlingtonTsvToJsonSchema(BUILTIN_ARLINGTON_GRAMMARS.Catalog, { objectName: "Catalog" });
    valSchemaInput.value = JSON.stringify(catSchema, null, 2);
    valInstanceInput.value = JSON.stringify(dom.Catalog, null, 2);
    runValidation();
  });

  // --- TAB 3: Draft-04 / Draft-07 -> Draft 2020-12 Schema Migrator & Linter ---
  const legacyInput = document.getElementById("legacy-schema-input");
  const migratedOutput = document.getElementById("migrated-schema-output");
  legacyInput.value = JSON.stringify(
    {
      $schema: "http://json-schema.org/draft-04/schema#",
      id: "https://example.org/pdf-box.schema.json",
      definitions: {
        coord: { type: "number", minimum: 0, exclusiveMinimum: true },
      },
      type: "object",
      properties: {
        MediaBox: {
          type: "array",
          items: [
            { $ref: "#/definitions/coord" },
            { $ref: "#/definitions/coord" },
            { type: "number" },
            { type: "number" },
          ],
          additionalItems: false,
        },
      },
      dependencies: {
        CropBox: ["MediaBox"],
      },
    },
    null,
    2
  );

  function runMigrate() {
    try {
      const raw = JSON.parse(legacyInput.value);
      const res = migrateAndLintToDraft202012(raw);
      migratedOutput.textContent = JSON.stringify(res, null, 2);
    } catch (err) {
      migratedOutput.textContent = `Migration Error: ${err.message}`;
    }
  }
  document.getElementById("btn-migrate").addEventListener("click", runMigrate);

  // Initialize default views
  tsvInput.value = BUILTIN_ARLINGTON_GRAMMARS.Catalog;
  runCompile();
  runValidation();
  runMigrate();
});
