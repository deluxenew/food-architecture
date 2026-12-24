#!/usr/bin/env node
/**
 * generate-model.mjs — извлекает модель данных проекта (результ object).
 *
 * Источник истины:
 *  - сущности + поля (структура)  ← drizzle-TS схема  backend/src/database/schema
 *  - связи (рёбра графа)          ← SQL-миграции      backend/src/database/migrations (FOREIGN KEY … REFERENCES)
 *  - неявные связи                ← конвенция имён (*Id → таблица), помечены inferred:true
 *
 * Выход: public/data-model.json — входно-выходная точка для изменений схемы в большом проекте.
 * Агентские правила: всегда сверяться с этой моделью (связи между сущностями) до и после изменений.
 *
 * Запуск: node scripts/generate-model.mjs [backendPath] [outPath]
 * По умолчанию: backendPath=../backend, out=public/data-model.json
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const BACKEND = process.argv[2] ?? '../backend';
const OUT = process.argv[3] ?? 'public/data-model.json';
const SCHEMA_DIR = join(BACKEND, 'src', 'database', 'schema');
const MIG_DIR = join(BACKEND, 'src', 'database', 'migrations');

// ---- domain mapping (table -> домен для группировки в UI) ----
const DOMAIN_MAP = {
  categories: 'menu', products: 'menu', modifier_options: 'menu', product_modifiers: 'menu', stations: 'menu',
  orders: 'orders', order_items: 'orders', order_number_seq: 'orders', queue_items: 'orders',
  customers: 'customers', customer_favorites: 'customers', couriers: 'customers', courier_ratings: 'customers',
  delivery_orders: 'delivery',
  payments: 'payments', invoices: 'payments', subscriptions: 'payments',
  loyalty_accounts: 'loyalty', loyalty_transactions: 'loyalty',
  ad_campaigns: 'ads', ad_creatives: 'ads', ad_clicks: 'ads', ad_impressions: 'ads', ad_stats_daily: 'ads',
  order_stats_daily: 'analytics',
  files: 'files',
  tenant_settings: 'tenant',
  tenants: 'platform', users: 'platform', platform_settings: 'platform', audit_logs: 'platform', idempotency_keys: 'platform',
  refresh_tokens: 'auth', otp_codes: 'auth', password_reset_tokens: 'auth', telegram_link_tokens: 'auth', staff_invites: 'auth',
  outbox_events: 'platform', notification_log: 'notifications', notification_templates: 'notifications', push_subscriptions: 'notifications',
};

function walkTs(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walkTs(p));
    else if (e.endsWith('.ts') && e !== 'index.ts') out.push(p);
  }
  return out;
}
function walkSql(dir) {
  const out = [];
  if (!statSync(dir).isDirectory?.() ) {}
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walkSql(p));
    else if (e.endsWith('.sql')) out.push(p);
  }
  return out;
}

// ---- enums (два прохода: сначала собираем все enum, потом таблицы) ----
const enumValues = {};    // enumName -> [values]
const enumVarToName = {}; // varName  -> enumName
function parseEnumsInto(text) {
  const re = /const\s+(\w+)\s*=\s*(?:\w+\.enum|pgEnum)\(\s*'([^']+)'\s*,\s*\[([\s\S]*?)\]/g;
  let m;
  while ((m = re.exec(text))) {
    enumVarToName[m[1]] = m[2];
    enumValues[m[2]] = m[3].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  }
}

// ---- вырезание сбалансированного {…} (quote-aware) ----
function extractObject(text, openIdx) {
  let depth = 0, inStr = false, quote = '';
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === quote) inStr = false; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = true; quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return { start: openIdx, end: i, inner: text.slice(openIdx + 1, i) }; }
  }
  return null;
}

// ---- парсинг колонок (post-by-post, каждая колонка на своей строке) ----
const COL_RE = /^\s*(\w+)\s*:\s*(.+?),?\s*$/;
function parseColumns(inner) {
  const cols = [];
  for (const raw of inner.split('\n')) {
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line || line === ',') continue;
    const m = COL_RE.exec(line);
    if (!m) continue;
    const [, prop, expr] = m;
    const fnM = /^(\w+)\s*\(/.exec(expr);
    const typeFn = fnM ? fnM[1] : 'unknown';
    const colM = /'([^']+)'|"([^"]+)"/.exec(expr);
    const dbColumn = colM ? (colM[1] ?? colM[2]) : prop;
    const lenM = /length:\s*(\d+)/.exec(expr);
    const col = {
      name: prop,
      column: dbColumn,
      type: typeFn,
      notNull: /\.notNull\(\)/.test(expr),
      primaryKey: /\.primaryKey\(\)/.test(expr),
      unique: /\.unique\(\)/.test(expr),
      isArray: /\.array\(\)/.test(expr),
    };
    if (lenM) col.length = Number(lenM[1]);
    if (/\.defaultRandom\(\)/.test(expr)) col.default = 'random';
    else if (/\.defaultNow\(\)/.test(expr)) col.default = 'now()';
    else {
      const dM = /\.default\(\s*('[^']*'|[\d.]+|true|false|\[\s*\])\s*\)/.exec(expr);
      if (dM) col.default = dM[1].replace(/^['"]|['"]$/g, '');
    }
    if (enumVarToName[typeFn]) {
      col.type = 'enum';
      col.enum = enumVarToName[typeFn];
      col.enumValues = enumValues[enumVarToName[typeFn]] ?? [];
    }
    if (col.isArray) col.type += '[]';
    const refM = /\.references\(\(\)\s*=>\s*(\w+)\.(\w+)(?:,\s*\{\s*onDelete:\s*'(\w+)'\s*\})?\s*\)/.exec(expr);
    if (refM) col.references = { table: refM[1], column: refM[2], onDelete: refM[3] ?? null };
    cols.push(col);
  }
  return cols;
}

function parseSchema() {
  const files = walkTs(SCHEMA_DIR);
  for (const f of files) parseEnumsInto(readFileSync(f, 'utf8')); // pass 1: enums
  const entities = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const schema = /(^|[\\/])public([\\/]|$)/.test(file) ? 'public'
                 : /(^|[\\/])tenant([\\/]|$)/.test(file) ? 'tenant' : 'unknown';
    const re = /(?:pgTable|\w+\.table)\(\s*'([^']+)'\s*,\s*\{/g;
    let m;
    while ((m = re.exec(text))) {
      const table = m[1];
      const openIdx = m.index + m[0].length - 1;
      const obj = extractObject(text, openIdx);
      if (!obj) continue;
      entities.push({
        id: `${schema}.${table}`,
        name: table,
        schema,
        domain: DOMAIN_MAP[table] ?? 'other',
        source: `src/database/schema/${schema}/${basename(file, '.ts')}.ts`,
        fields: parseColumns(obj.inner),
      });
    }
  }
  return entities;
}

// ---- связи из SQL-миграций ----
function parseMigrationRelations() {
  const rels = [];
  const groups = [
    { dir: join(MIG_DIR, 'public'), migSchema: 'public' },
    { dir: join(MIG_DIR, 'tenant'), migSchema: 'tenant' },
  ];
  for (const { dir, migSchema } of groups) {
    let files;
    try { files = walkSql(dir); } catch { continue; }
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      let currentTable = null;
      for (const raw of text.split('\n')) {
        const line = raw.trim();
        const ct = /^CREATE TABLE(?: IF NOT EXISTS)?\s+"?(\w+)"?/i.exec(line);
        if (ct) { currentTable = ct[1]; continue; }
        if (!/REFERENCES/i.test(line) || !currentTable) continue;
        const rm = /REFERENCES\s+"?(?:public\.)?(\w+)"?\s*\(\s*"?(\w+)"?\s*\)(?:\s+ON DELETE\s+(CASCADE|SET NULL|RESTRICT|SET DEFAULT|NO ACTION))?/i.exec(line);
        if (!rm) continue;
        const fkCol = /FOREIGN KEY\s*\(\s*"?(\w+)"?\s*\)/i.exec(line);
        const cm = /^\s*"?(\w+)"?\s+\w/.exec(line);
        rels.push({
          fromTable: currentTable,
          fromSchema: migSchema,
          column: fkCol ? fkCol[1] : (cm ? cm[1] : null),
          toTable: rm[1],
          toColumn: rm[2],
          onDelete: rm[3] ? rm[3].toUpperCase().replace(/\s+/g, '_') : null,
          source: `migrations/${migSchema}/${basename(f)}`,
        });
      }
    }
  }
  return rels;
}

// ---- неявные связи по конвенции имён (*Id → таблица) ----
const IRREGULAR = { category: 'categories', city: 'cities', country: 'countries' };
function inferRelations(entities, explicitSet) {
  const byName = new Map(entities.map(e => [e.name, e]));
  const out = [];
  for (const e of entities) {
    const explicitCols = new Set(
      [...explicitSet].filter(r => r.fromTable === e.name).map(r => r.column)
    );
    for (const f of e.fields) {
      if (!/Id$/.test(f.name) && !/_id$/.test(f.column)) continue;
      if (explicitCols.has(f.column)) continue; // уже есть явный FK
      const base = f.name.replace(/Id$/, '').toLowerCase();
      const cand = IRREGULAR[base] ?? (base.endsWith('s') ? base : base + 's');
      const target = byName.get(cand) ?? byName.get(base);
      if (target) {
        out.push({
          fromTable: e.name, fromSchema: e.schema, column: f.column,
          toTable: target.name, toSchema: target.schema, toColumn: 'id',
          onDelete: null, source: 'inferred (naming-convention)', inferred: true,
        });
      }
    }
  }
  return out;
}

// ---- сборка ----
function build() {
  const entities = parseSchema();
  const migRels = parseMigrationRelations();
  const tableSchema = new Map(entities.map(e => [e.name, e.schema]));
  const byId = new Map(entities.map(e => [e.id, e]));

  // явные связи -> прикрепить к сущностям
  const explicitSet = new Set();
  for (const r of migRels) {
    const fromId = `${r.fromSchema}.${r.fromTable}`;
    const toSchema = tableSchema.get(r.toTable) ?? 'unknown';
    const toId = `${toSchema}.${r.toTable}`;
    if (!byId.has(fromId) || !byId.has(toId)) continue; // пропустить битые
    explicitSet.add({ ...r, toSchema });
    byId.get(fromId).relations = byId.get(fromId).relations ?? [];
    byId.get(fromId).relations.push({
      to: toId, type: 'many-to-one', column: r.column,
      onDelete: r.onDelete, source: r.source, inferred: false,
    });
  }
  // неявные
  for (const r of inferRelations(entities, explicitSet)) {
    const fromId = `${r.fromSchema}.${r.fromTable}`;
    const toId = `${r.toSchema}.${r.toTable}`;
    if (!byId.has(fromId) || !byId.has(toId)) continue;
    byId.get(fromId).relations = byId.get(fromId).relations ?? [];
    byId.get(fromId).relations.push({
      to: toId, type: 'many-to-one', column: r.column,
      onDelete: r.onDelete, source: r.source, inferred: true,
    });
  }
  // входящие связи (reverse) — для удобства UI
  for (const e of entities) {
    e.inbound = [];
    for (const o of entities) {
      for (const r of (o.relations ?? [])) {
        if (r.to === e.id) e.inbound.push({ from: o.id, column: r.column, type: r.type, inferred: r.inferred });
      }
    }
  }

  const model = {
    meta: {
      generatedAt: new Date().toISOString(),
      source: 'drizzle-schema (fields) + sql-migrations (relations)',
      backend: BACKEND,
      counts: {
        entities: entities.length,
        public: entities.filter(e => e.schema === 'public').length,
        tenant: entities.filter(e => e.schema === 'tenant').length,
        fields: entities.reduce((s, e) => s + e.fields.length, 0),
        relationsExplicit: explicitSet.size,
        relationsInferred: entities.reduce((s, e) => s + (e.relations ?? []).filter(r => r.inferred).length, 0),
      },
    },
    schemas: ['public', 'tenant'],
    entities,
  };
  return model;
}

const model = build();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(model, null, 2), 'utf8');

// ---- валидация / сводка ----
const c = model.meta.counts;
console.log(`✓ model written → ${OUT}`);
console.log(`  entities: ${c.entities} (public ${c.public} / tenant ${c.tenant})`);
console.log(`  fields:   ${c.fields}`);
console.log(`  relations: explicit ${c.relationsExplicit} + inferred ${c.relationsInferred}`);
const empty = model.entities.filter(e => e.fields.length === 0);
if (empty.length) {
  console.log(`  ⚠ entities with 0 fields (parse gap): ${empty.map(e => e.id).join(', ')}`);
} else {
  console.log('  ✓ every entity has ≥1 field');
}