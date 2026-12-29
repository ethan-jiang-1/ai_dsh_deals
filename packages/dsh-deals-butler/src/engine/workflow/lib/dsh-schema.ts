/**
 * Browser-safe DSH 0.3.0-rc.4 JSON Schema subset validator and lossless-JSON
 * helpers for v2 Multi-Role Workflows. Zero `node:*` imports, zero `any`.
 */
import { isPlainRecord } from '../../deal-economics-core.ts'

export interface ValidationIssue {
  readonly jsonPath: string
  readonly message: string
  readonly allowed?: string
  readonly fixHint: string
}

const DSH_SCHEMA_CONSTRAINTS = new Set(['type', 'oneOf', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const'])
const DSH_SCHEMA_ANNOTATIONS = new Set(['description', 'title', 'default', 'examples'])
const DSH_SCHEMA_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'])
const DSH_ONE_OF_SIBLINGS = ['properties', 'required', 'additionalProperties', 'items', 'enum', 'const'] as const

export function isSafeRelativePath(raw: string): boolean {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed === '.' || trimmed === './' || trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[A-Za-z]:/.test(trimmed)) return false
  if (trimmed.includes('\u0000')) return false
  const segs = trimmed.replace(/\\/g, '/').split('/').filter((s) => s !== '' && s !== '.')
  if (segs.length === 0) return false
  return !trimmed.replace(/\\/g, '/').split('/').some((seg) => seg === '..')
}

/** Lossless JSON value check matching DSH's isJsonValue (no undefined/NaN/-0/Date/sparse arrays). */
export function isLosslessJsonValue(value: unknown, seen: Set<object> = new Set()): boolean {
  if (value === null) return true
  const kind = typeof value
  if (kind === 'string' || kind === 'boolean') return true
  if (kind === 'number') return Number.isFinite(value) && !Object.is(value, -0)
  if (kind !== 'object') return false
  const obj = value as object
  if (seen.has(obj)) return false
  seen.add(obj)
  try {
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i += 1) {
        if (!(i in obj) || !isLosslessJsonValue((obj as unknown[])[i], seen)) return false
      }
      return true
    }
    const proto: unknown = Object.getPrototypeOf(obj)
    if (proto !== Object.prototype && proto !== null) return false
    for (const [, v] of Object.entries(obj)) {
      if (v === undefined || !isLosslessJsonValue(v, seen)) return false
    }
    return true
  } finally {
    seen.delete(obj)
  }
}

function scalarMatchesDshType(type: string, value: unknown): boolean {
  switch (type) {
    case 'string': return typeof value === 'string'
    case 'number': return typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0)
    case 'integer': return typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0) && Number.isInteger(value)
    case 'boolean': return typeof value === 'boolean'
    case 'null': return value === null
    default: return false
  }
}

function checkDshSchemaNode(
  node: unknown,
  path: string,
  issues: ValidationIssue[],
  seen: Set<object>,
  depth = 0,
): void {
  if (depth > 8) {
    issues.push({
      jsonPath: path,
      message: 'schema nesting exceeds depth 8',
      fixHint: 'Flatten nested objects to keep DSH outputSchema shallow.',
    })
    return
  }
  if (!isPlainRecord(node)) {
    issues.push({
      jsonPath: path,
      message: 'schema node must be a plain object',
      fixHint: 'Provide a JSON Schema object such as { "type": "object", "properties": {} }.',
    })
    return
  }
  if (seen.has(node)) {
    issues.push({
      jsonPath: path,
      message: 'schema is circular',
      fixHint: 'Inline acyclic object definitions without circular references.',
    })
    return
  }
  seen.add(node)
  try {
    for (const key of Object.keys(node)) {
      if (DSH_SCHEMA_CONSTRAINTS.has(key) || DSH_SCHEMA_ANNOTATIONS.has(key)) continue
      issues.push({
        jsonPath: `${path}.${key}`,
        message: `unsupported DSH JSON Schema keyword "${key}"`,
        allowed: 'type, oneOf, properties, required, additionalProperties, items, enum, const, description, title, default, examples',
        fixHint: `Remove "${key}" from outputSchema; DSH 0.3.0-rc.4 rejects keywords outside its strict subset (e.g. minLength/minimum/pattern/anyOf/$ref).`,
      })
    }
    for (const key of DSH_SCHEMA_ANNOTATIONS) {
      if (!Object.hasOwn(node, key)) continue
      if ((key === 'description' || key === 'title') && typeof node[key] !== 'string') {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} must be a string`,
          fixHint: `Set ${key} to a plain string.`,
        })
        continue
      }
      if (!isLosslessJsonValue(node[key])) {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} annotation must be lossless JSON data`,
          fixHint: 'Use lossless JSON data (no NaN, -0, undefined, Date or sparse arrays).',
        })
      }
    }
    const hasType = Object.hasOwn(node, 'type')
    const hasOneOf = Object.hasOwn(node, 'oneOf')
    if (hasType && hasOneOf) {
      issues.push({
        jsonPath: path,
        message: 'schema node cannot declare both type and oneOf',
        fixHint: 'Use either "type" or "oneOf", never both on the same node.',
      })
      return
    }
    if (hasOneOf) {
      for (const sib of DSH_ONE_OF_SIBLINGS) {
        if (Object.hasOwn(node, sib)) {
          issues.push({
            jsonPath: `${path}.${sib}`,
            message: `keyword "${sib}" is not allowed beside oneOf`,
            fixHint: `Move "${sib}" inside each branch of oneOf.`,
          })
        }
      }
      if (!Array.isArray(node.oneOf) || node.oneOf.length < 2) {
        issues.push({
          jsonPath: `${path}.oneOf`,
          message: 'oneOf must be an array of at least 2 schemas',
          fixHint: 'Provide at least two schema branches in oneOf.',
        })
      } else {
        node.oneOf.forEach((branch, idx) => checkDshSchemaNode(branch, `${path}.oneOf[${idx}]`, issues, seen, depth + 1))
      }
      return
    }
    if (!hasType) {
      for (const sib of DSH_ONE_OF_SIBLINGS) {
        if (Object.hasOwn(node, sib)) {
          issues.push({
            jsonPath: `${path}.${sib}`,
            message: `keyword "${sib}" requires "type" or "oneOf"`,
            fixHint: `Add "type" (e.g. "object" or "array") beside "${sib}".`,
          })
        }
      }
      return
    }
    const t = node.type
    if (typeof t !== 'string' || !DSH_SCHEMA_TYPES.has(t)) {
      issues.push({
        jsonPath: `${path}.type`,
        message: `invalid schema type "${String(t)}"`,
        allowed: [...DSH_SCHEMA_TYPES].join(', '),
        fixHint: 'Use a single scalar type string (no type arrays).',
      })
      return
    }
    const allowedFor: Readonly<Record<string, readonly string[]>> = {
      properties: ['object'],
      required: ['object'],
      additionalProperties: ['object'],
      items: ['array'],
      enum: ['string', 'number', 'integer', 'boolean', 'null'],
      const: ['string', 'number', 'integer', 'boolean', 'null'],
    }
    for (const [key, types] of Object.entries(allowedFor)) {
      if (Object.hasOwn(node, key) && !types.includes(t)) {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} is not supported on type "${t}"`,
          fixHint: `Move "${key}" onto a schema of type ${types.join('/')}.`,
        })
      }
    }
    if (t === 'object') {
      if (Object.hasOwn(node, 'additionalProperties') && typeof node.additionalProperties !== 'boolean') {
        issues.push({
          jsonPath: `${path}.additionalProperties`,
          message: 'additionalProperties must be boolean',
          fixHint: 'Set additionalProperties to false or true.',
        })
      }
      const props = Object.hasOwn(node, 'properties') ? node.properties : undefined
      if (props !== undefined) {
        if (!isPlainRecord(props)) {
          issues.push({
            jsonPath: `${path}.properties`,
            message: 'properties must be an object of schemas',
            fixHint: 'Map each property name to a schema object.',
          })
        } else {
          for (const [k, v] of Object.entries(props)) {
            checkDshSchemaNode(v, `${path}.properties.${k}`, issues, seen, depth + 1)
          }
        }
      }
      if (Object.hasOwn(node, 'required')) {
        if (!Array.isArray(node.required) || !node.required.every((r) => typeof r === 'string')) {
          issues.push({
            jsonPath: `${path}.required`,
            message: 'required must be an array of strings',
            fixHint: 'Provide property names as strings inside required[].',
          })
        } else {
          const propRecord = isPlainRecord(props) ? props : undefined
          for (const reqKey of node.required) {
            if (!propRecord || !Object.hasOwn(propRecord, reqKey)) {
              issues.push({
                jsonPath: `${path}.required`,
                message: `required names "${reqKey}" which is missing from properties`,
                fixHint: `Declare "${reqKey}" in properties or remove it from required.`,
              })
            }
          }
        }
      }
    } else if (t === 'array') {
      if (Object.hasOwn(node, 'items')) {
        checkDshSchemaNode(node.items, `${path}.items`, issues, seen, depth + 1)
      }
    } else {
      const enumValue = node.enum
      const enumValid = Array.isArray(enumValue) && enumValue.length > 0
        && enumValue.every((entry) => scalarMatchesDshType(t, entry))
      if (Object.hasOwn(node, 'enum') && !enumValid) {
        issues.push({
          jsonPath: `${path}.enum`,
          message: `enum must be a non-empty array of ${t} values`,
          fixHint: `Use a non-empty enum of ${t} literals matching the declared type.`,
        })
      }
      if (Object.hasOwn(node, 'const')) {
        if (!scalarMatchesDshType(t, node.const)) {
          issues.push({
            jsonPath: `${path}.const`,
            message: `const must be a ${t} value`,
            fixHint: `Use a ${t} literal for const.`,
          })
        } else if (enumValid && !(enumValue as unknown[]).includes(node.const)) {
          issues.push({
            jsonPath: `${path}.const`,
            message: 'const must be one of enum values when both are declared',
            fixHint: 'Add the const value to enum or remove one of them.',
          })
        }
      }
    }
  } finally {
    seen.delete(node)
  }
}

/** Browser-safe validator mirroring `@deepseek-ai/dsh-tools` `assertObjectJsonSchema`. */
export function assertDshSubsetObjectSchema(
  schema: unknown,
  rootPath = 'outputSchema',
): { readonly ok: boolean; readonly issues: readonly ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  checkDshSchemaNode(schema, rootPath, issues, new Set())
  if (issues.length === 0 && (!isPlainRecord(schema) || schema.type !== 'object')) {
    issues.push({
      jsonPath: `${rootPath}.type`,
      message: 'root outputSchema must have type "object"',
      allowed: 'object',
      fixHint: 'Wrap the output schema in { "type": "object", "properties": { ... } }.',
    })
  }
  return { ok: issues.length === 0, issues }
}

/** Lightweight browser-safe validator against a DSH-subset JSON Schema node. */
export function validateDshSubsetValue(
  schema: Readonly<Record<string, unknown>>,
  value: unknown,
  path = 'value',
): string[] {
  const errs: string[] = []
  if (Array.isArray(schema.oneOf)) {
    let matches = 0
    for (const branch of schema.oneOf) {
      if (isPlainRecord(branch) && validateDshSubsetValue(branch, value, path).length === 0) matches += 1
    }
    if (matches !== 1) errs.push(`${path} must match exactly one oneOf branch (matched ${matches})`)
    return errs
  }
  const t = schema.type
  if (t === undefined) return errs
  if (t === 'object') {
    if (!isPlainRecord(value)) return [`${path} must be an object`]
    const props = isPlainRecord(schema.properties) ? schema.properties : null
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (typeof reqKey === 'string' && (!Object.hasOwn(value, reqKey) || value[reqKey] === undefined)) {
          errs.push(`missing required property "${path}.${reqKey}"`)
        }
      }
    }
    if (props) {
      for (const [k, childSchema] of Object.entries(props)) {
        if (Object.hasOwn(value, k) && value[k] !== undefined && isPlainRecord(childSchema)) {
          errs.push(...validateDshSubsetValue(childSchema, value[k], `${path}.${k}`))
        }
      }
    }
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(value)) {
        if (!props || !Object.hasOwn(props, k)) {
          errs.push(`unexpected property "${path}.${k}" (additionalProperties: false)`)
        }
      }
    }
    return errs
  }
  if (t === 'array') {
    if (!Array.isArray(value)) return [`${path} must be an array`]
    if (isPlainRecord(schema.items)) {
      for (let i = 0; i < value.length; i += 1) {
        errs.push(...validateDshSubsetValue(schema.items, value[i], `${path}[${i}]`))
      }
    }
    return errs
  }
  if (t === 'string' && typeof value !== 'string') errs.push(`${path} must be a string`)
  else if (t === 'boolean' && typeof value !== 'boolean') errs.push(`${path} must be a boolean`)
  else if (t === 'null' && value !== null) errs.push(`${path} must be null`)
  else if (t === 'number' && (typeof value !== 'number' || !Number.isFinite(value) || Object.is(value, -0))) errs.push(`${path} must be a finite number`)
  else if (t === 'integer' && (typeof value !== 'number' || !Number.isFinite(value) || Object.is(value, -0) || !Number.isInteger(value))) errs.push(`${path} must be an integer`)
  if (errs.length === 0 && Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    errs.push(`${path} must be one of enum values`)
  }
  if (errs.length === 0 && Object.hasOwn(schema, 'const') && value !== schema.const) {
    errs.push(`${path} must equal const value`)
  }
  return errs
}
