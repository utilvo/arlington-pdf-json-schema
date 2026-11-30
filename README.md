# arlington-pdf-json-schema

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Dialect: JSON Schema 2020-12](https://img.shields.io/badge/JSON%20Schema-Draft%202020--12-1d4ed8)](https://json-schema.org/draft/2020-12/schema)
[![npm version](https://img.shields.io/npm/v/arlington-pdf-json-schema.svg)](https://www.npmjs.com/package/arlington-pdf-json-schema)

Zero-dependency **Model-to-Schema Compiler**, **JSON Schema Draft 2020-12 Validator**, and **Draft-04/07 → 2020-12 Schema Migrator** bridging the **ISO 32000-2:2020 Arlington PDF DOM specification** (published by the PDF Association as 12-column TSV predicate grammars) with the modern **JSON Schema** ecosystem.

---

## Why This Library Exists

The official **Arlington PDF Model** defines every dictionary, stream, and array in ISO 32000-2:2020 across 12-column `.tsv` files using domain-specific predicate expressions (such as `fn:SinceVersion(1.5,stream)`, `[SinglePage;OneColumn]`, and `rectangle`). Standard JSON validators, OpenAPI toolchains, code generators, and IDE language servers cannot consume Arlington `.tsv` files directly.

`arlington-pdf-json-schema` compiles Arlington `.tsv` tables into standards-compliant **JSON Schema Draft 2020-12** (or **Draft-07**) documents, validates JSON and extracted PDF object graphs using the official **JSON Schema §12.4 Standard Output Formats (`flag` and `basic`)**, and migrates legacy Draft-04/07 schemas to Draft 2020-12.

---

## Installation

Requires **Node.js >= 18** (pure ECMAScript Modules, **0 runtime dependencies**):

```bash
npm install arlington-pdf-json-schema
```

Or run directly without installation via `npx`:

```bash
npx arlington-pdf-json-schema --help
```

---

## ISO 32000-2 Arlington → JSON Schema Draft 2020-12 Mapping

| Arlington TSV Column / Type | Compiled JSON Schema Draft 2020-12 Construct |
| :--- | :--- |
| `Type = boolean / integer / number` | `{ "type": "boolean" \| "integer" \| "number" }` |
| `Type = name / string / string-ascii` | `{ "type": "string" }` |
| `Type = rectangle` | `$ref: "#/$defs/pdfRectangle"` (`prefixItems` tuple of 4 `number` items + `"items": false`) |
| `Type = matrix` | `{ "type": "array", "items": { "type": "number" }, "minItems": 6, "maxItems": 6 }` |
| `Type = date` | `$ref: "#/$defs/pdfDate"` (ISO 32000 §7.9.4 `D:YYYYMMDDHHmmSS...` regex `pattern`) |
| `Type = stream` | `$ref: "#/$defs/pdfStream"` (`object` requiring integer `Length >= 0`) |
| `Type = stream;array` (union types) | `{ "oneOf": [ { "$ref": "#/$defs/pdfStream" }, { "type": "array" } ] }` |
| `Required = TRUE` | Added to object-level `"required": [...]` array |
| `Required = fn:IsRequired(...)` | Preserved in `"x-arlington-requiredPredicate"` vendor extension |
| `DeprecatedIn = 2.0` | Native Draft 2020-12 `"deprecated": true` (§9.3) + `"x-pdf-deprecatedIn": "2.0"` |
| `PossibleValues = [0;90;180;270]` | Typed `"enum": [0, 90, 180, 270]` (or `"const"` when single-valued, e.g. `"const": "Catalog"`) |
| `DefaultValue = SinglePage` | `"default": "SinglePage"` (typed boolean/number/string coercion) |
| `Link = [PageTreeNode]` | `"x-arlington-links": ["PageTreeNode"]` |

---

## Programmatic API Usage (ESM / TypeScript)

### 1. Compile Arlington TSV Grammar to JSON Schema Draft 2020-12

```javascript
import {
  BUILTIN_ARLINGTON_GRAMMARS,
  compileArlingtonTsvToJsonSchema,
} from "arlington-pdf-json-schema";

const catalogSchema = compileArlingtonTsvToJsonSchema(
  BUILTIN_ARLINGTON_GRAMMARS.Catalog,
  {
    objectName: "Catalog",
    dialect: "2020-12", // or "draft-07"
  }
);

console.log(catalogSchema.$schema);
// => "https://json-schema.org/draft/2020-12/schema"
```

### 2. Validate Instances with Official §12.4 `flag` and `basic` Output Units

The built-in Draft 2020-12 validator supports `$defs` / `$ref` (including sibling keywords), `prefixItems`, `items`, `required`, `dependentRequired`, `properties`, `patternProperties`, `additionalProperties`, `enum`, `const`, numeric bounds (`minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`), `pattern`, `format` (`date`, `date-time`, `uri`, `email`, `uuid`, `ipv4`), and boolean/conditional applicators (`allOf`, `anyOf`, `oneOf`, `not`, `if`/`then`/`else`):

```javascript
import { validateJsonSchema } from "arlington-pdf-json-schema";

const result = validateJsonSchema(
  {
    Type: "WrongType",
    PageLayout: "InvalidLayout",
  },
  catalogSchema,
  { outputFormat: "basic" } // "flag" | "basic"
);

console.log(JSON.stringify(result, null, 2));
```

Example RFC 6901 JSON Pointer `basic` output:

```json
{
  "valid": false,
  "errors": [
    {
      "instanceLocation": "",
      "keywordLocation": "#/required",
      "error": "Missing required property 'Pages'."
    },
    {
      "instanceLocation": "/Type",
      "keywordLocation": "#/properties/Type/const",
      "error": "Instance does not match required const \"Catalog\"."
    },
    {
      "instanceLocation": "/PageLayout",
      "keywordLocation": "#/properties/PageLayout/enum",
      "error": "Value \"InvalidLayout\" is not one of [\"SinglePage\", \"OneColumn\", ...]."
    }
  ]
}
```

### 3. Migrate Legacy Draft-04 / Draft-07 Schemas to Draft 2020-12

```javascript
import { migrateAndLintToDraft202012 } from "arlington-pdf-json-schema";

const { migratedSchema, lintNotes } = migrateAndLintToDraft202012({
  $schema: "http://json-schema.org/draft-04/schema#",
  id: "https://example.org/pdf-box.schema.json",
  definitions: {
    positiveNum: { type: "number", minimum: 0, exclusiveMinimum: true },
  },
  type: "object",
  properties: {
    MediaBox: {
      type: "array",
      items: [
        { $ref: "#/definitions/positiveNum" },
        { type: "number" },
      ],
      additionalItems: false,
    },
  },
  dependencies: {
    CropBox: ["MediaBox"],
  },
});
// Automatically upgrades:
// - `id` -> `$id`
// - `definitions` & `#/definitions/*` -> `$defs` & `#/$defs/*`
// - Draft-04 boolean `exclusiveMinimum: true` + `minimum: 0` -> `exclusiveMinimum: 0`
// - Tuple `items: [...]` + `additionalItems: false` -> `prefixItems: [...]` + `items: false`
// - `dependencies` -> `dependentRequired` / `dependentSchemas`
```

---

## Command-Line Interface (CLI)

```bash
# Compile a built-in or local 12-column Arlington .tsv file into Draft 2020-12
npx arlington-pdf-json-schema compile-tsv --builtin PageObject --dialect 2020-12 > PageObject.schema.json
npx arlington-pdf-json-schema compile-tsv ./FontDescriptor.tsv --dialect 2020-12 > FontDescriptor.schema.json

# Validate a JSON instance with §12.4 'basic' or 'flag' output
npx arlington-pdf-json-schema validate PageObject.schema.json page-instance.json --output basic

# Upgrade a legacy Draft-04 / Draft-07 JSON Schema to Draft 2020-12
npx arlington-pdf-json-schema migrate legacy-schema.json > upgraded-2020-12.schema.json

# Extract Catalog & PageObject dictionaries from a binary PDF and validate against Arlington schemas
npx arlington-pdf-json-schema audit-pdf sample.pdf
```

---

## Repository Structure & Testing

```text
arlington-pdf-json-schema/
├── index.html                              # Zero-upload interactive 3-tab Web Studio
├── package.json                            # Zero-dependency ESM package & CLI manifest
├── src/
│   ├── index.js                            # Public SDK exports
│   ├── cli.js                              # Node.js CLI entry point
│   ├── compiler/
│   │   └── arlingtonToJsonSchema.js        # 12-column Arlington TSV -> Draft 2020-12 compiler
│   ├── validator/
│   │   └── draft2020Validator.js           # Draft 2020-12 evaluator (§12.4 output) & migrator
│   └── extractor/
│       └── pdfDomToJsonExtractor.js        # Binary PDF dictionary -> JSON object extractor
├── web/
│   ├── app.js                              # Browser studio controller
│   └── styles.css
└── tests/
    └── arlington.test.js                   # Automated Node test runner suite (`npm test`)
```

Run the test suite locally:

```bash
npm test
```

---

## License & Maintainer

Released under the [MIT License](./LICENSE). Maintained by Islam Ayoub ([Utilvo](https://utilvo.com)).
- Interactive Web Studio: https://utilvo.github.io/arlington-pdf-json-schema/
