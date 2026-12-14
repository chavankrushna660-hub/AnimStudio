// @ts-nocheck
import React, { useMemo, useState, useRef } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Copy,
  Layers as LayersIcon,
  Search,
  Box,
  X,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { Layer, VectorObject } from '../types';

const ROW_HEIGHT = 34;

export default function LeftPanel(props: any) {
  const {
    objects = {},
    selectedObjectId,
    setSelectedObjectId,
    updateObject,
    deleteObject,
    layers = [],
    setLayers,
    activeLayerId,
    setActiveLayerId,
    open,
    setOpen,
    activeTool,
    add3DModel,
    duplicateObject,
    brushSettings,
    setBrushSettings,
    fillToolColor,
    setFillToolColor,
    eraserSettings,
    setEraserSettings,
    bulkObjectCount = 0,
  } = props;

  const [searchQuery, setSearchQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  const [layersExpanded, setLayersExpanded] = useState(true);
  const listViewportHeight = 260;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Filtered object list prepared for O(1) virtualized windowing (handles 100k rows cleanly)
  const filteredObjects = useMemo(() => {
    const arr = Object.values(objects) as VectorObject[];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return arr;
    return arr.filter(o => (o.name || o.id).toLowerCase().includes(q) || o.type.toLowerCase().includes(q));
  }, [objects, searchQuery]);

  if (!open) return null;

  const totalRows = filteredObjects.length;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 4);
  const endIdx = Math.min(totalRows, Math.ceil((scrollTop + listViewportHeight) / ROW_HEIGHT) + 4);
  const visibleRows = filteredObjects.slice(startIdx, endIdx);

  const handleAddLayer = () => {
    const newId = `layer_${Date.now()}`;
    const nextLayer: Layer = {
      id: newId,
      name: `Layer ${layers.length + 1}`,
      zIndex: layers.length + 1,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'normal',
    };
    setLayers((prev: Layer[]) => [...prev, nextLayer]);
    setActiveLayerId(newId);
  };

  const handleDeleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    setLayers((prev: Layer[]) => prev.filter(l => l.id !== id));
    if (activeLayerId === id) {
      const remaining = layers.find((l: Layer) => l.id !== id);
      if (remaining) setActiveLayerId(remaining.id);
    }
  };

  return (
    <aside className="w-64 bg-neutral-900 border-r border-neutral-800 flex flex-col shrink-0 h-full overflow-hidden text-neutral-200 select-none z-10">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-800 bg-neutral-950/60">
        <div className="flex items-center gap-2">
          <LayersIcon className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-black uppercase tracking-wider text-white">Layers & Scene</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tool Quick Settings (Brush / Fill / Eraser / 3D Models) */}
      {(activeTool === 'BRS' || activeTool === 'PEN') && brushSettings && (
        <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-neutral-300">Stroke Width</span>
            <span className="font-mono tabular-nums text-amber-400">{brushSettings.strokeWidth}px</span>
          </div>
          <input
            type="range"
            min={1}
            max={48}
            value={brushSettings.strokeWidth}
            onChange={e => setBrushSettings({ ...brushSettings, strokeWidth: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-neutral-300">Ink Color</span>
            <input
              type="color"
              value={brushSettings.strokeColor}
              onChange={e => setBrushSettings({ ...brushSettings, strokeColor: e.target.value })}
              className="w-8 h-6 rounded bg-transparent cursor-pointer border border-neutral-700"
            />
          </div>
        </div>
      )}

      {activeTool === 'FIL' && (
        <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 flex items-center justify-between">
          <span className="text-[11px] font-bold text-neutral-300">Fill Color</span>
          <input
            type="color"
            value={fillToolColor}
            onChange={e => setFillToolColor(e.target.value)}
            className="w-10 h-7 rounded bg-transparent cursor-pointer border border-neutral-700"
          />
        </div>
      )}

      {activeTool === 'ERS' && eraserSettings && (
        <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-neutral-300">Eraser Radius</span>
            <span className="font-mono tabular-nums text-amber-400">{eraserSettings.radius}px</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            value={eraserSettings.radius}
            onChange={e => setEraserSettings({ ...eraserSettings, radius: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>
      )}

      {activeTool === '3DM' && add3DModel && (
        <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
            <Box className="w-3.5 h-3.5" />
            <span>Spawn 3D Proxy</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['box', 'sphere', 'character', 'car', 'chair', 'sword'] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => add3DModel(t)}
                className="py-1.5 px-1.5 rounded-lg bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 text-[10px] font-bold capitalize cursor-pointer transition-colors"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Layers Section */}
      <div className="border-b border-neutral-800">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setLayersExpanded(!layersExpanded)}
            className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-300 cursor-pointer"
          >
            {layersExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <span>Layers ({layers.length})</span>
          </button>
          <button
            type="button"
            onClick={handleAddLayer}
            className="p-1 rounded-lg bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 text-neutral-300 cursor-pointer"
            title="Add Layer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {layersExpanded && (
          <div className="max-h-36 overflow-y-auto px-2 pb-2 space-y-1">
            {layers.map((layer: Layer) => {
              const active = layer.id === activeLayerId;
              return (
                <div
                  key={layer.id}
                  onClick={() => setActiveLayerId(layer.id)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-neutral-950/50 border-neutral-800/80 text-neutral-300 hover:bg-neutral-800/70'
                  }`}
                >
                  <span className="truncate font-semibold flex-1">{layer.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setLayers((prev: Layer[]) =>
                          prev.map(l => (l.id === layer.id ? { ...l, visible: !l.visible } : l))
                        );
                      }}
                      className="p-1 rounded hover:bg-neutral-800 cursor-pointer"
                      title="Toggle Visibility"
                    >
                      {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-neutral-500" />}
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setLayers((prev: Layer[]) =>
                          prev.map(l => (l.id === layer.id ? { ...l, locked: !l.locked } : l))
                        );
                      }}
                      className="p-1 rounded hover:bg-neutral-800 cursor-pointer"
                      title="Toggle Lock"
                    >
                      {layer.locked ? <Lock className="w-3 h-3 text-rose-400" /> : <Unlock className="w-3 h-3 text-neutral-500" />}
                    </button>
                    {layers.length > 1 && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleDeleteLayer(layer.id);
                        }}
                        className="p-1 rounded hover:bg-rose-900/50 text-neutral-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Virtualized Scene Objects List (Handles 100k+ smoothly) */}
      <div className="flex-1 flex flex-col min-h-0 p-2.5 gap-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-neutral-300">
            Objects ({(totalRows + bulkObjectCount).toLocaleString()})
          </span>
          {bulkObjectCount > 0 && (
            <span className="font-mono tabular-nums text-[10px] text-amber-400">
              +{bulkObjectCount.toLocaleString()} GPU
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search scene objects..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 placeholder-neutral-500 outline-none focus:border-amber-500"
          />
        </div>

        <div
          ref={scrollRef}
          onScroll={e => setScrollTop((e.target as HTMLDivElement).scrollTop)}
          className="flex-1 overflow-y-auto relative rounded-xl bg-neutral-950/60 border border-neutral-800/80"
        >
          {totalRows === 0 ? (
            <div className="p-4 text-center text-[11px] text-neutral-500 leading-relaxed">
              {bulkObjectCount > 0
                ? `${bulkObjectCount.toLocaleString()} objects active in Hyper GPU Buffer. Draw or add vector shapes to list here.`
                : 'No vector objects on this frame. Use Brush, Pen, Shape, or 100k Engine.'}
            </div>
          ) : (
            <div style={{ height: totalRows * ROW_HEIGHT, position: 'relative' }}>
              {visibleRows.map((obj, idx) => {
                const realIdx = startIdx + idx;
                const isSelected = obj.id === selectedObjectId;
                return (
                  <div
                    key={obj.id}
                    onClick={() => setSelectedObjectId(obj.id)}
                    style={{
                      position: 'absolute',
                      top: realIdx * ROW_HEIGHT,
                      left: 4,
                      right: 4,
                      height: ROW_HEIGHT - 4,
                    }}
                    className={`flex items-center justify-between px-2 rounded-lg text-xs cursor-pointer border transition-colors ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                        : 'bg-neutral-900/70 border-transparent hover:bg-neutral-800 text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                        style={{ backgroundColor: obj.fillColor !== 'transparent' ? obj.fillColor : obj.strokeColor }}
                      />
                      <span className="truncate font-medium">{obj.name || obj.id}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {duplicateObject && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            duplicateObject(obj.id);
                          }}
                          className="p-1 rounded hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                          title="Duplicate"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                      {updateObject && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            updateObject(obj.id, { isHidden: !obj.isHidden });
                          }}
                          className="p-1 rounded hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                          title="Toggle Hide"
                        >
                          {obj.isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      )}
                      {deleteObject && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            deleteObject(obj.id);
                          }}
                          className="p-1 rounded hover:bg-rose-900/60 text-neutral-500 hover:text-rose-400 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
