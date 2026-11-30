export type LangCode = 'en' | 'hi' | 'te' | 'ta' | 'kn';
export type Side = 'front' | 'back' | 'left' | 'right';

export type RoomType =
  | 'living' | 'dining' | 'kitchen' | 'pooja' | 'bath' | 'bedroom' | 'lounge' | 'study' | 'store' | 'utility'
  | 'stairs' | 'lobby' | 'balcony' | 'garden' | 'parking';

// ---------- Design ----------
export interface Plot { w: number; d: number }

export interface DesignFeatures {
  kitchen?: boolean; openKitchen?: boolean; pooja?: boolean; balcony?: boolean; garden?: boolean; parking?: boolean;
  study?: boolean; store?: boolean; utility?: boolean; dining?: boolean; guest?: boolean;
}

export interface Requirements {
  bedrooms?: number;
  bathrooms?: number;
  plot?: Plot;
  floors?: number;
  budget?: number;
  facing?: string;
  balconySide?: Side;
  features?: DesignFeatures;
}

export interface Room {
  id: string;
  type: RoomType;
  name: string;
  floor: number;
  weight: number; // target area share (sq ft)
  open?: boolean;
  master?: boolean;
  attachedTo?: string;
}

export interface Design {
  plot: Plot;
  floors: number;
  budget: number | null;
  facing: string;
  openKitchen: boolean;
  garden: boolean;
  parking: boolean;
  balcony: { side: Side; floor: number } | null;
  rooms: Room[];
  version: number;
}

export interface Rect { x: number; y: number; w: number; d: number }
export interface PlacedRoom extends Rect {
  id: string;
  type: RoomType;
  name: string;
  floor?: number;
  open?: boolean;
  master?: boolean;
  fixed?: boolean;
  side?: Side;
}
export interface Layout {
  plot: Plot;
  footprint: Rect;
  setbacks: { side: number; rear: number; front: number };
  floors: { index: number; rooms: PlacedRoom[] }[];
  outdoor: PlacedRoom[];
  builtUp: number;
  estCost: number;
}

export interface RoomRef { type: RoomType | 'master'; index: number; end: number; text: string; number?: number; label?: string }

export type DesignCommand =
  | { action: 'addFloor' }
  | { action: 'removeFloor' }
  | { action: 'setFloors'; floors: number }
  | { action: 'add'; type: RoomType | 'master'; ref: RoomRef | null; floor: number | null; attached: boolean }
  | { action: 'remove'; ref: RoomRef }
  | { action: 'resize'; ref: RoomRef; factor: number }
  | { action: 'setSize'; ref: RoomRef; w: number; d: number }
  | { action: 'move'; ref: RoomRef; side: Side }
  | { action: 'moveFloor'; ref: RoomRef; floor: number }
  | { action: 'facing'; facing: string }
  | { action: 'undo' };

export interface CommandResult { design: Design; message: string; changed: string[]; ok: boolean }

// ---------- Construction tracking ----------
export type WorkType =
  | 'site' | 'foundation' | 'plinth' | 'columns' | 'slab' | 'walls' | 'electrical' | 'plumbing' | 'plaster'
  | 'flooring' | 'doors' | 'painting' | 'finishing';
export type MilestoneStatus = 'pending' | 'in_progress' | 'done';
export type Category = 'Labour' | 'Materials' | 'Professional & approvals' | 'Other';

export interface Milestone {
  id: string;
  work: WorkType;
  floor: number | null;
  name: string;
  status: MilestoneStatus;
  date: string | null;
  sort: number;
}

export interface ProgressItem { kind: 'progress'; work: WorkType; floor: number | null; status: Exclude<MilestoneStatus, 'pending'>; percent: number | null; text?: string; milestoneId?: string; milestoneName?: string }
export interface MaterialItem { kind: 'material'; material: string; qty: number | null; unit: string; cost: number | null }
export interface PaymentItem { kind: 'payment'; amount: number | null; payee: string; category: Category; note: string }
export interface NoteItem { kind: 'note'; text: string }
export type UpdateItem = (ProgressItem | MaterialItem | PaymentItem | NoteItem) & { unclear?: ('amount' | 'qty')[] };

export type Entry = UpdateItem & {
  id: string;
  date: string; // YYYY-MM-DD
  ts: number;
  photo?: string | null; // URL
  transcript?: string | null;
};

export interface Project {
  id: string;
  name: string;
  startDate: string;
  budget: number;
  design: Design;
  changes: { text: string; at: string }[];
  milestones: Milestone[];
  entries: Entry[];
}

export type QueryRange = 'all' | 'month' | 'lastMonth' | 'week' | 'today';
export interface Query {
  type: 'spend' | 'pending' | 'progress' | 'material' | 'budget' | 'photos' | null;
  range: QueryRange;
  category: Category | null;
  payee: string | null;
  material: string | null;
}

export interface NewEntriesInput { items: UpdateItem[]; date?: string; photo?: string | null; transcript?: string | null }
