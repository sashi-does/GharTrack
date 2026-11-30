import type { Layout, PlacedRoom } from '@ghartrack/core';
import { useEffect, useRef } from 'react';
import { useDesignUi } from '../../store/designUi';
import { HouseScene } from '../../three/HouseScene';

export function HouseViewer({ layout, onSelect, sceneRef }: { layout: Layout; onSelect: (r: PlacedRoom) => void; sceneRef?: React.MutableRefObject<HouseScene | null> }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HouseScene | null>(null);
  const { floor, walls, flashIds, flashAt, selected } = useDesignUi();
  const firstBuild = useRef(true);

  useEffect(() => {
    const s = new HouseScene(host.current!, { onSelect: (r) => onSelectRef.current(r) });
    scene.current = s;
    if (sceneRef) sceneRef.current = s;
    return () => { s.dispose(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    s.mode = { floor, walls };
    s.build(layout, firstBuild.current);
    if (firstBuild.current) firstBuild.current = false;
  }, [layout, floor, walls]);

  useEffect(() => { if (flashIds.length) scene.current?.flash(flashIds); }, [flashAt, flashIds]);
  useEffect(() => { scene.current?.select(selected); }, [selected]);
  useEffect(() => { scene.current?.resetView(); }, [floor]);

  return <div ref={host} className="h-full w-full touch-none" aria-label="Interactive 3D house model. Drag to rotate, pinch to zoom." />;
}
