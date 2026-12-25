/** Модель данных (результ object) — то, что генерирует scripts/generate-model.mjs. */

export interface Field {
  name: string;
  column: string;
  type: string;
  notNull?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  isArray?: boolean;
  length?: number;
  default?: string | number | boolean;
  enum?: string;
  enumValues?: string[];
  references?: { table: string; column: string; onDelete: string | null };
}

export interface Relation {
  to: string;
  type: string;
  column: string | null;
  onDelete: string | null;
  source: string;
  inferred: boolean;
}

export interface Inbound {
  from: string;
  column: string | null;
  type: string;
  inferred: boolean;
}

export interface Entity {
  id: string;
  name: string;
  schema: string; // 'public' | 'tenant'
  domain: string;
  source: string;
  fields: Field[];
  relations?: Relation[];
  inbound?: Inbound[];
}

/** Геометрия «связного полигона» сущности. */
export interface Geom {
  faces: number;    // граней (= max(4, число связей))
  radius: number;   // огибающий радиус (из фиксированной длины грани)
  apothem: number;  // расстояние от центра до середины грани
  theta: number;    // поворот полигона (нормали смотрят на соседей)
}

export interface ModelMeta {
  generatedAt: string;
  source: string;
  backend: string;
  counts: Record<string, number>;
}

export interface DataModel {
  meta: ModelMeta;
  schemas: string[];
  entities: Entity[];
}