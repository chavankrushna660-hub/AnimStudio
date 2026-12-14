import React from 'react';
import { X, RotateCcw, Trash2 } from 'lucide-react';

interface Props {
  position: { x: number; y: number };
  onPositionChange: (pos: { x: number; y: number }) => void;
  property: 'rotate' | 'scale' | 'height' | 'width' | 'skew' | 'move';
  onPropertyChange: (prop: 'rotate' | 'scale' | 'height' | 'width' | 'skew' | 'move') => void;
  incrementValue: number;
  onIncrementChange: (val: number) => void;
  decrementValue: number;
  onDecrementChange: (val: number) => void;
  axis: 'x' | 'y' | 'z' | 'all';
  onAxisChange: (ax: 'x' | 'y' | 'z' | 'all') => void;
  pointCount: number;
  isDeleteMode: boolean;
  onToggleDeleteMode: () => void;
  onClearAllPoints: () => void;
  onReset: () => void;
  onClose: () => void;
}

export default function MWPTransformHud({
  position,
  property,
  onPropertyChange,
  incrementValue,
  onIncrementChange,
  decrementValue,
  onDecrementChange,
  axis,
  onAxisChange,
  pointCount,
  isDeleteMode,
  onToggleDeleteMode,
  onClearAllPoints,
  onReset,
  onClose,
}: Props) {
  const propsList: Array<'scale' | 'rotate' | 'move' | 'width' | 'height' | 'skew'> = [
    'scale', 'rotate', 'move', 'width', 'height', 'skew',
  ];

  return (
    <div
      className="fixed z-40 w-64 bg-neutral-900/95 border border-neutral-700 rounded-2xl shadow-2xl p-3 text-xs text-neutral-200 space-y-2.5"
      style={{ left: Math.max(80, position.x), top: Math.max(80, position.y) }}
    >
      <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
        <span className="font-bold text-amber-400">Mesh Warp ({pointCount} pts)</span>
        <button type="button" onClick={onClose} className="p-1 rounded hover:bg-neutral-800 text-neutral-400 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {propsList.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => onPropertyChange(p)}
            className={`px-2 py-1 rounded-lg capitalize font-semibold cursor-pointer ${
              property === p ? 'bg-amber-500 text-neutral-950' : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
        {(['all', 'x', 'y'] as const).map(ax => (
          <button
            key={ax}
            type="button"
            onClick={() => onAxisChange(ax)}
            className={`flex-1 py-1 rounded-lg uppercase font-bold cursor-pointer ${
              axis === ax ? 'bg-neutral-100 text-neutral-950' : 'bg-neutral-800 text-neutral-400'
            }`}
          >
            {ax}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px] tabular-nums">
          <span className="text-neutral-400">Positive</span>
          <span className="text-amber-300 font-mono">+{incrementValue}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={incrementValue}
          onChange={e => onIncrementChange(Number(e.target.value))}
          className="w-full accent-amber-500"
        />
        <div className="flex justify-between text-[11px] tabular-nums">
          <span className="text-neutral-400">Negative</span>
          <span className="text-sky-300 font-mono">-{decrementValue}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={decrementValue}
          onChange={e => onDecrementChange(Number(e.target.value))}
          className="w-full accent-sky-500"
        />
      </div>

      <div className="flex items-center gap-1.5 pt-1 border-t border-neutral-800">
        <button
          type="button"
          onClick={onToggleDeleteMode}
          className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
            isDeleteMode ? 'bg-rose-600 text-white' : 'bg-neutral-800 text-neutral-300'
          }`}
        >
          {isDeleteMode ? 'Delete On' : 'Delete Pt'}
        </button>
        <button type="button" onClick={onReset} className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 cursor-pointer" title="Reset">
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={onClearAllPoints} className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-900 text-rose-300 cursor-pointer" title="Clear Points">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
