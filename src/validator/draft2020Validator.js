// SPDX-License-Identifier: MIT
/**
 * @file draft2020Validator.js
 * @description Zero-dependency JSON Schema Draft 2020-12 validator & schema migrator/linter
 * implementing the official JSON Schema Standard Output Formats (`flag` and `basic`
 * per https://json-schema.org/draft/2020-12/json-schema-core#section-12.4) with
 * RFC 6901 JSON Pointer `instanceLocation` and `keywordLocation`.
 */

const FORMAT_VALIDATORS = {
  date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  "date-time": (v) =>
    /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/.test(v),
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  uri: (v) => /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s]+$/.test(v) || /^urn:[A-Za-z0-9][A-Za-z0-9-]{0,31}:[^\s]+$/.test(v),
  uuid: (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
  ipv4: (v) =>
    /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(v),
};

function escapeJsonPointer(token) {
  return String(token).replace(/~/g, "~0").replace(/\//g, "~1");
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (typeof a === "object") {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;
    return true;
  }
  return false;
}

function getJsonType(val) {
  if (val === null) return "null";
  if (Array.isArray(val)) return "array";
  if (typeof val === "number") return Number.isInteger(val) ? "integer" : "number";
  return typeof val;
}

function matchesType(val, expected) {
  const actual = getJsonType(val);
  if (expected === "number") return actual === "number" || actual === "integer";
  return actual === expected;
}

function resolveLocalRef(rootSchema, refUri) {
  if (!refUri || !refUri.startsWith("#/")) {
    return refUri === "#" ? rootSchema : null;
  }
  const parts = refUri
    .slice(2)
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur = rootSchema;
  for (const p of parts) {
    if (!cur || typeof cur !== "object" || !(p in cur)) return null;
    cur = cur[p];
  }
  return cur;
}

function evaluateNode(instance, schema, rootSchema, instPtr, kwPtr, errors, formatAssertion) {
  if (typeof schema === "boolean") {
    if (!schema) {
      errors.push({
        instanceLocation: instPtr || "",
        keywordLocation: kwPtr || "",
        error: "Boolean false schema rejects all instances.",
      });
      return false;
    }
    return true;
  }

  if (!schema || typeof schema !== "object") return true;

  let valid = true;

  // $ref resolution (Draft 2020-12 allows sibling keywords alongside $ref!)
  if (typeof schema.$ref === "string") {
    const target = resolveLocalRef(rootSchema, schema.$ref);
    if (target !== null) {
      const ok = evaluateNode(instance, target, rootSchema, instPtr, `${kwPtr}/$ref`, errors, formatAssertion);
      if (!ok) valid = false;
    }
  }

  // type
  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.some((t) => matchesType(instance, t))) {
      errors.push({
        instanceLocation: instPtr,
        keywordLocation: `${kwPtr}/type`,
        error: `Expected type ${allowed.join(" | ")}, received ${getJsonType(instance)}.`,
      });
      valid = false;
    }
  }

  // const
  if (schema.const !== undefined && !deepEqual(instance, schema.const)) {
    errors.push({
      instanceLocation: instPtr,
      keywordLocation: `${kwPtr}/const`,
      error: `Instance does not match required const ${JSON.stringify(schema.const)}.`,
    });
    valid = false;
  }

  // enum
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => deepEqual(instance, e))) {
    errors.push({
      instanceLocation: instPtr,
      keywordLocation: `${kwPtr}/enum`,
      error: `Value ${JSON.stringify(instance)} is not one of [${schema.enum.map((x) => JSON.stringify(x)).join(", ")}].`,
    });
    valid = false;
  }

  // Numeric keywords
  if (typeof instance === "number") {
    if (typeof schema.minimum === "number" && instance < schema.minimum) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/minimum`, error: `${instance} < minimum ${schema.minimum}.` });
      valid = false;
    }
    if (typeof schema.maximum === "number" && instance > schema.maximum) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/maximum`, error: `${instance} > maximum ${schema.maximum}.` });
      valid = false;
    }
    if (typeof schema.exclusiveMinimum === "number" && instance <= schema.exclusiveMinimum) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/exclusiveMinimum`, error: `${instance} <= exclusiveMinimum ${schema.exclusiveMinimum}.` });
      valid = false;
    }
    if (typeof schema.exclusiveMaximum === "number" && instance >= schema.exclusiveMaximum) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/exclusiveMaximum`, error: `${instance} >= exclusiveMaximum ${schema.exclusiveMaximum}.` });
      valid = false;
    }
    if (typeof schema.multipleOf === "number" && schema.multipleOf > 0) {
      const quotient = instance / schema.multipleOf;
      if (Math.abs(quotient - Math.round(quotient)) > 1e-9) {
        errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/multipleOf`, error: `${instance} is not a multiple of ${schema.multipleOf}.` });
        valid = false;
      }
    }
  }

  // String keywords
  if (typeof instance === "string") {
    const codePoints = Array.from(instance).length;
    if (typeof schema.minLength === "number" && codePoints < schema.minLength) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/minLength`, error: `String length ${codePoints} < minLength ${schema.minLength}.` });
      valid = false;
    }
    if (typeof schema.maxLength === "number" && codePoints > schema.maxLength) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/maxLength`, error: `String length ${codePoints} > maxLength ${schema.maxLength}.` });
      valid = false;
    }
    if (typeof schema.pattern === "string") {
      const rx = new RegExp(schema.pattern);
      if (!rx.test(instance)) {
        errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/pattern`, error: `String does not match pattern /${schema.pattern}/.` });
        valid = false;
      }
    }
    if (formatAssertion && typeof schema.format === "string" && FORMAT_VALIDATORS[schema.format]) {
      if (!FORMAT_VALIDATORS[schema.format](instance)) {
        errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/format`, error: `String is not a valid '${schema.format}'.` });
        valid = false;
      }
    }
  }

  // Array keywords (including Draft 2020-12 `prefixItems` + `items`)
  if (Array.isArray(instance)) {
    if (typeof schema.minItems === "number" && instance.length < schema.minItems) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/minItems`, error: `Array length ${instance.length} < minItems ${schema.minItems}.` });
      valid = false;
    }
    if (typeof schema.maxItems === "number" && instance.length > schema.maxItems) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/maxItems`, error: `Array length ${instance.length} > maxItems ${schema.maxItems}.` });
      valid = false;
    }
    if (schema.uniqueItems === true) {
      for (let i = 0; i < instance.length; i++) {
        for (let j = i + 1; j < instance.length; j++) {
          if (deepEqual(instance[i], instance[j])) {
            errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/uniqueItems`, error: `Duplicate items at indices ${i} and ${j}.` });
            valid = false;
            i = instance.length;
            break;
          }
        }
      }
    }

    let startAdditionalIdx = 0;
    if (Array.isArray(schema.prefixItems)) {
      startAdditionalIdx = schema.prefixItems.length;
      for (let i = 0; i < Math.min(instance.length, schema.prefixItems.length); i++) {
        const ok = evaluateNode(
          instance[i],
          schema.prefixItems[i],
          rootSchema,
          `${instPtr}/${i}`,
          `${kwPtr}/prefixItems/${i}`,
          errors,
          formatAssertion
        );
        if (!ok) valid = false;
      }
    }

    if (schema.items !== undefined) {
      for (let i = startAdditionalIdx; i < instance.length; i++) {
        const ok = evaluateNode(
          instance[i],
          schema.items,
          rootSchema,
          `${instPtr}/${i}`,
          `${kwPtr}/items`,
          errors,
          formatAssertion
        );
        if (!ok) valid = false;
      }
    }
  }

  // Object keywords
  if (instance !== null && typeof instance === "object" && !Array.isArray(instance)) {
    const keys = Object.keys(instance);

    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(instance, reqKey)) {
          errors.push({
            instanceLocation: instPtr,
            keywordLocation: `${kwPtr}/required`,
            error: `Missing required property '${reqKey}'.`,
          });
          valid = false;
        }
      }
    }

    if (schema.dependentRequired && typeof schema.dependentRequired === "object") {
      for (const [prop, deps] of Object.entries(schema.dependentRequired)) {
        if (Object.prototype.hasOwnProperty.call(instance, prop) && Array.isArray(deps)) {
          for (const dep of deps) {
            if (!Object.prototype.hasOwnProperty.call(instance, dep)) {
              errors.push({
                instanceLocation: instPtr,
                keywordLocation: `${kwPtr}/dependentRequired/${escapeJsonPointer(prop)}`,
                error: `Property '${prop}' requires '${dep}' to be present.`,
              });
              valid = false;
            }
          }
        }
      }
    }

    const evaluatedKeys = new Set();
    if (schema.properties && typeof schema.properties === "object") {
      for (const [pKey, pSchema] of Object.entries(schema.properties)) {
        if (Object.prototype.hasOwnProperty.call(instance, pKey)) {
          evaluatedKeys.add(pKey);
          const escKey = escapeJsonPointer(pKey);
          const ok = evaluateNode(
            instance[pKey],
            pSchema,
            rootSchema,
            `${instPtr}/${escKey}`,
            `${kwPtr}/properties/${escKey}`,
            errors,
            formatAssertion
          );
          if (!ok) valid = false;
        }
      }
    }

    if (schema.patternProperties && typeof schema.patternProperties === "object") {
      for (const [pat, patSchema] of Object.entries(schema.patternProperties)) {
        const rx = new RegExp(pat);
        for (const k of keys) {
          if (rx.test(k)) {
            evaluatedKeys.add(k);
            const ok = evaluateNode(
              instance[k],
              patSchema,
              rootSchema,
              `${instPtr}/${escapeJsonPointer(k)}`,
              `${kwPtr}/patternProperties/${escapeJsonPointer(pat)}`,
              errors,
              formatAssertion
            );
            if (!ok) valid = false;
          }
        }
      }
    }

    if (schema.additionalProperties !== undefined) {
      for (const k of keys) {
        if (!evaluatedKeys.has(k)) {
          const escKey = escapeJsonPointer(k);
          const ok = evaluateNode(
            instance[k],
            schema.additionalProperties,
            rootSchema,
            `${instPtr}/${escKey}`,
            `${kwPtr}/additionalProperties`,
            errors,
            formatAssertion
          );
          if (!ok) valid = false;
        }
      }
    }
  }

  // Applicators: allOf, anyOf, oneOf, not, if/then/else
  if (Array.isArray(schema.allOf)) {
    schema.allOf.forEach((sub, idx) => {
      const ok = evaluateNode(instance, sub, rootSchema, instPtr, `${kwPtr}/allOf/${idx}`, errors, formatAssertion);
      if (!ok) valid = false;
    });
  }

  if (Array.isArray(schema.anyOf)) {
    const anyPassed = schema.anyOf.some((sub) =>
      evaluateNode(instance, sub, rootSchema, instPtr, `${kwPtr}/anyOf`, [], formatAssertion)
    );
    if (!anyPassed) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/anyOf`, error: "Instance did not satisfy any subschema in anyOf." });
      valid = false;
    }
  }

  if (Array.isArray(schema.oneOf)) {
    let matchCount = 0;
    schema.oneOf.forEach((sub) => {
      if (evaluateNode(instance, sub, rootSchema, instPtr, `${kwPtr}/oneOf`, [], formatAssertion)) matchCount++;
    });
    if (matchCount !== 1) {
      errors.push({
        instanceLocation: instPtr,
        keywordLocation: `${kwPtr}/oneOf`,
        error: `Expected exactly 1 matching subschema in oneOf, matched ${matchCount}.`,
      });
      valid = false;
    }
  }

  if (schema.not !== undefined) {
    const notMatched = evaluateNode(instance, schema.not, rootSchema, instPtr, `${kwPtr}/not`, [], formatAssertion);
    if (notMatched) {
      errors.push({ instanceLocation: instPtr, keywordLocation: `${kwPtr}/not`, error: "Instance matched disallowed 'not' subschema." });
      valid = false;
    }
  }

  if (schema.if !== undefined) {
    const condOk = evaluateNode(instance, schema.if, rootSchema, instPtr, `${kwPtr}/if`, [], formatAssertion);
    if (condOk && schema.then !== undefined) {
      if (!evaluateNode(instance, schema.then, rootSchema, instPtr, `${kwPtr}/then`, errors, formatAssertion)) valid = false;
    } else if (!condOk && schema.else !== undefined) {
      if (!evaluateNode(instance, schema.else, rootSchema, instPtr, `${kwPtr}/else`, errors, formatAssertion)) valid = false;
    }
  }

  return valid;
}

/**
 * Validate a JSON instance against a JSON Schema (Draft 2020-12 / Draft-07) and emit
 * official JSON Schema Standard Output (`flag` or `basic`).
 *
 * @param {any} instance
 * @param {Object|boolean} schema
 * @param {Object} [options]
 * @param {"flag"|"basic"} [options.outputFormat="basic"]
 * @param {boolean} [options.formatAssertion=true]
 * @returns {Object} Standard JSON Schema output unit
 */
export function validateJsonSchema(instance, schema, options = {}) {
  const outputFormat = options.outputFormat === "flag" ? "flag" : "basic";
  const formatAssertion = options.formatAssertion !== false;
  const errors = [];

  const valid = evaluateNode(instance, schema, schema, "", "#", errors, formatAssertion);

  if (outputFormat === "flag") {
    return { valid };
  }
  return valid
    ? { valid: true }
    : {
        valid: false,
        errors,
      };
}

/**
 * Lint and migrate legacy Draft-04 / Draft-07 JSON Schemas to JSON Schema Draft 2020-12.
 * Upgrades:
 *  - `definitions` -> `$defs` & `#/definitions/...` `$ref`s -> `#/$defs/...`
 *  - Draft-04 boolean `exclusiveMinimum` / `exclusiveMaximum` -> numeric keywords
 *  - Tuple `items: [...]` + `additionalItems` -> Draft 2020-12 `prefixItems` + `items`
 *  - `dependencies` -> split into `dependentRequired` & `dependentSchemas`
 *
 * @param {Object} legacySchema
 * @returns {{ migratedSchema: Object, lintNotes: string[] }}
 */
export function migrateAndLintToDraft202012(legacySchema) {
  const notes = [];

  function transform(node, pathStr = "#") {
    if (!node || typeof node !== "object") return node;
    if (Array.isArray(node)) return node.map((item, idx) => transform(item, `${pathStr}/${idx}`));

    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$schema") continue;
      if (k === "id" && typeof v === "string" && !node.$id) {
        out.$id = v;
        notes.push(`${pathStr}: Renamed Draft-04 'id' to '$id'.`);
        continue;
      }
      if (k === "definitions") {
        out.$defs = transform(v, `${pathStr}/$defs`);
        notes.push(`${pathStr}: Migrated 'definitions' to Draft 2020-12 '$defs'.`);
        continue;
      }
      if (k === "$ref" && typeof v === "string" && v.startsWith("#/definitions/")) {
        out.$ref = v.replace(/^#\/definitions\//, "#/$defs/");
        notes.push(`${pathStr}: Rewrote $ref '${v}' -> '${out.$ref}'.`);
        continue;
      }
      if (k === "exclusiveMinimum" && typeof v === "boolean") {
        if (v === true && typeof node.minimum === "number") {
          out.exclusiveMinimum = node.minimum;
          delete out.minimum;
          notes.push(`${pathStr}: Converted Draft-04 boolean exclusiveMinimum + minimum (${node.minimum}) to numeric exclusiveMinimum.`);
        }
        continue;
      }
      if (k === "exclusiveMaximum" && typeof v === "boolean") {
        if (v === true && typeof node.maximum === "number") {
          out.exclusiveMaximum = node.maximum;
          delete out.maximum;
          notes.push(`${pathStr}: Converted Draft-04 boolean exclusiveMaximum + maximum (${node.maximum}) to numeric exclusiveMaximum.`);
        }
        continue;
      }
      if (k === "items" && Array.isArray(v)) {
        out.prefixItems = v.map((sub, i) => transform(sub, `${pathStr}/prefixItems/${i}`));
        if (node.additionalItems !== undefined) {
          out.items = transform(node.additionalItems, `${pathStr}/items`);
        }
        notes.push(`${pathStr}: Converted tuple 'items' array to Draft 2020-12 'prefixItems'.`);
        continue;
      }
      if (k === "additionalItems" && Array.isArray(node.items)) {
        continue;
      }
      if (k === "dependencies" && v && typeof v === "object" && !Array.isArray(v)) {
        const depReq = {};
        const depSchemas = {};
        for (const [dk, dv] of Object.entries(v)) {
          if (Array.isArray(dv)) depReq[dk] = dv;
          else depSchemas[dk] = transform(dv, `${pathStr}/dependentSchemas/${dk}`);
        }
        if (Object.keys(depReq).length > 0) out.dependentRequired = depReq;
        if (Object.keys(depSchemas).length > 0) out.dependentSchemas = depSchemas;
        notes.push(`${pathStr}: Split 'dependencies' into Draft 2020-12 'dependentRequired' / 'dependentSchemas'.`);
        continue;
      }

      if (k === "minimum" && node.exclusiveMinimum === true) continue;
      if (k === "maximum" && node.exclusiveMaximum === true) continue;

      out[k] = transform(v, `${pathStr}/${k}`);
    }
    return out;
  }

  const migrated = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...transform(legacySchema, "#"),
  };

  if (migrated.type === "object" && !migrated.properties && migrated.additionalProperties === undefined) {
    notes.push("Lint notice (#): Object schema defines neither 'properties' nor 'additionalProperties'.");
  }

  return { migratedSchema: migrated, lintNotes: notes };
}
