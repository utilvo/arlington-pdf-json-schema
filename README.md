# arlington-pdf-json-schema

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Dialect: JSON Schema 2020-12](https://img.shields.io/badge/JSON%20Schema-Draft%202020--12-1d4ed8)](https://json-schema.org/draft/2020-12/schema)

Zero-dependency **Model-to-Schema Compiler**, **JSON Schema Draft 2020-12 Validator**, and **Draft-04/07 → 2020-12 Schema Migrator** bridging **ISO 32000-2:2020 (Arlington PDF DOM TSV specification)** with the modern **JSON Schema** ecosystem.

## Core Modules

1. **Model-to-Schema Compiler (`src/compiler/arlingtonToJsonSchema.js`):**
   - Translates 12-column **Arlington PDF Model `.tsv` grammar definitions** (`Key`, `Type`, `SinceVersion`, `DeprecatedIn`, `Required`, `IndirectReference`, `Inheritable`, `DefaultValue`, `PossibleValues`, `SpecialCase`, `Link`, `Note`) into valid **JSON Schema Draft 2020-12** (`https://json-schema.org/draft/2020-12/schema`) and **Draft-07**.
   - Emits native Draft 2020-12 `prefixItems` + `items: false` tuple schemas for `rectangle` / `matrix` arrays, `$defs`, `deprecated: true` (`§9.3`), typed `enum`/`const` rules, and `x-arlington-*` vendor extensions.
2. **Draft 2020-12 Validator with Standard Output Units (`src/validator/draft2020Validator.js`):**
   - Implements core & validation vocabularies (`$defs`/`$ref` with sibling keywords, `prefixItems`, `items`, `dependentRequired`, `patternProperties`, `allOf`/`anyOf`/`oneOf`/`not`, `if`/`then`/`else`, and `format` assertions).
   - Emits official **JSON Schema §12.4 Standard Output Units** (`flag` and `basic` with RFC 6901 JSON Pointer `instanceLocation` and `keywordLocation`).
3. **Draft-04 / Draft-07 → Draft 2020-12 Migrator & Linter (`migrateAndLintToDraft202012`):**
   - Rewrites `id` → `$id`, `definitions` → `$defs` (including `#/definitions/*` `$ref`s), boolean `exclusiveMinimum`/`exclusiveMaximum` → numeric thresholds, tuple `items: [...]` + `additionalItems` → `prefixItems` + `items`, and splits `dependencies` into `dependentRequired` / `dependentSchemas`.
4. **PDF DOM Extractor (`src/extractor/pdfDomToJsonExtractor.js`):**
   - Extracts live `Catalog` and `PageObject` dictionaries from raw ISO 32000 PDF binaries for direct Draft 2020-12 validation.

## CLI Quick Start

```bash
# Compile an Arlington TSV grammar into JSON Schema Draft 2020-12
npx arlington-pdf-json-schema compile-tsv --builtin Catalog --dialect 2020-12 > Catalog.schema.json

# Validate a JSON instance with official §12.4 'basic' RFC 6901 output
npx arlington-pdf-json-schema validate Catalog.schema.json instance.json --output basic

# Migrate a legacy Draft-04 / Draft-07 schema to Draft 2020-12
npx arlington-pdf-json-schema migrate legacy.schema.json

# Audit a real PDF file against compiled Arlington Draft 2020-12 schemas
npx arlington-pdf-json-schema audit-pdf document.pdf
```

## Maintainer & Companion Tools

Maintained by **Islam Ayoub** at the **Utilvo Document & Schema Engineering Lab** ([utilvo.com](https://utilvo.com)):
- Live Zero-Upload Studio: https://utilvo.github.io/arlington-pdf-json-schema/
- Full 560+ Object Interactive Arlington Inspector: [Utilvo Arlington PDF Model Explorer](https://utilvo.com/pdf-tools/arlington-pdf-model)
- JSON Schema & JSON Formatter Studio: [Utilvo JSON Formatter & Validator](https://utilvo.com/web-dev/json-formatter-validator)
