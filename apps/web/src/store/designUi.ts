import { create } from 'zustand';

export type ViewKind = '3d' | 'plan';
interface DesignUiState {
  view: ViewKind;
  floor: 'all' | number;
  walls: 'cut' | 'full';
  selected: string | null;
  flashIds: string[];
  flashAt: number;
  set: (p: Partial<Omit<DesignUiState, 'set' | 'flash'>>) => void;
  flash: (ids: string[]) => void;
}

export const useDesignUi = create<DesignUiState>((set) => ({
  view: '3d',
  floor: 'all',
  walls: 'cut',
  selected: null,
  flashIds: [],
  flashAt: 0,
  set: (p) => set(p),
  flash: (ids) => set({ flashIds: ids, flashAt: Date.now() }),
}));
