import type { SerializedEditorState } from 'lexical';

/**
 * The envelope every document is stored in. `body` is Lexical JSON exactly as
 * the editor gives it; everything about how a reader looks at it (transpose,
 * capo, notation) stays outside.
 *
 * scribo-core 0.2.0 has no envelope or migration helpers yet (its README lists
 * them as planned), so the envelope is kept here until it has.
 */
export const CURRENT_SCHEMA = 1;

export type DocumentKind = 'note' | 'song';

export interface DocumentEnvelope {
  /** The version of this envelope and of what `body` may hold. */
  schema: typeof CURRENT_SCHEMA;
  kind: DocumentKind;
  title: string;
  body: SerializedEditorState;
  /** Counts saves. A save names the revision it started from. */
  revision: number;
  /** When it was last saved, as an ISO 8601 time. */
  updatedAt: string;
}

/** Lifts an envelope one schema version up: the entry at `n` reads schema `n` and returns `n + 1`. */
export type Migration = (older: Record<string, unknown>) => Record<string, unknown>;

/**
 * The migrations, by the schema version they read. Empty while schema 1 is
 * the only one there has been. Changing the envelope or what a body may hold
 * means raising {@link CURRENT_SCHEMA} and adding the step here.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type ReadResult =
  | { ok: true; envelope: DocumentEnvelope }
  /** Written by a newer version of the app: left alone, never overwritten. */
  | { ok: false; reason: 'newer'; schema: number }
  | { ok: false; reason: 'invalid' };

export function createEnvelope(
  kind: DocumentKind,
  title: string,
  body: SerializedEditorState,
  now: Date = new Date()
): DocumentEnvelope {
  return { schema: CURRENT_SCHEMA, kind, title, body, revision: 1, updatedAt: now.toISOString() };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A serialized node: an object with a type, whose children, if it has any, are nodes too. */
function isNode(value: unknown): boolean {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  return (
    value.children === undefined || (Array.isArray(value.children) && value.children.every(isNode))
  );
}

/**
 * Whether a value has the shape of Lexical JSON: a root with a tree of nodes
 * under it. It does not know the node types; an editor that does not have one
 * of them says so when it loads the body.
 */
export function isBody(value: unknown): value is SerializedEditorState {
  if (!isRecord(value) || !isRecord(value.root)) return false;
  return value.root.type === 'root' && Array.isArray(value.root.children) && isNode(value.root);
}

/**
 * Reads what a store holds as an envelope of the current schema, migrating an
 * older one step by step. It never throws: what cannot be read says why.
 */
export function readEnvelope(
  raw: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  current: number = CURRENT_SCHEMA
): ReadResult {
  if (!isRecord(raw) || typeof raw.schema !== 'number' || !Number.isInteger(raw.schema)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.schema > current) return { ok: false, reason: 'newer', schema: raw.schema };

  let value = raw;
  for (let schema = raw.schema; schema < current; schema++) {
    const migrate = migrations[schema];
    if (!migrate) return { ok: false, reason: 'invalid' };
    value = { ...migrate(value), schema: schema + 1 };
  }

  const { kind, title, body, revision, updatedAt } = value;
  if (
    (kind !== 'note' && kind !== 'song') ||
    typeof title !== 'string' ||
    !isBody(body) ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    typeof updatedAt !== 'string'
  ) {
    return { ok: false, reason: 'invalid' };
  }
  return {
    ok: true,
    envelope: { schema: CURRENT_SCHEMA, kind, title, body, revision, updatedAt },
  };
}
