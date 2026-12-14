import React from 'react';
import {
  MousePointer2,
  PenTool,
  Paintbrush,
  Shapes,
  PaintBucket,
  Eraser,
  Scissors,
  Lasso,
  Crosshair,
  Bone,
  Waves,
  Move,
  Sparkles,
  Camera,
  Flame,
  Combine,
  Gauge,
  Box,
  RotateCw,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Spline,
} from 'lucide-react';

interface ToolbarProps {
  activeTool: string;
  setActiveTool: (tool: string) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}

interface ToolDef {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.FC<{ className?: string }>;
  group: 'draw' | 'deform' | 'pro' | 'view';
  accent?: string;
}

const TOOLS: ToolDef[] = [
  // Core Draw & Edit Tools (Original AnimStudio)
  { id: 'SEL', label: 'Select', shortcut: 'V', icon: MousePointer2, group: 'draw' },
  { id: 'PEN', label: 'Pen', shortcut: 'P', icon: PenTool, group: 'draw' },
  { id: 'BRS', label: 'Brush', shortcut: 'B', icon: Paintbrush, group: 'draw' },
  { id: 'SHP', label: 'Shape', shortcut: 'U', icon: Shapes, group: 'draw' },
  { id: 'FIL', label: 'Fill', shortcut: 'G', icon: PaintBucket, group: 'draw' },
  { id: 'ERS', label: 'Eraser', shortcut: 'E', icon: Eraser, group: 'draw' },
  { id: 'KNF', label: 'Knife', shortcut: 'K', icon: Scissors, group: 'draw' },
  { id: 'LSO', label: 'Lasso', shortcut: 'L', icon: Lasso, group: 'draw' },

  // Rigging, Mesh & Sculpt Tools (Original AnimStudio)
  { id: 'PVT', label: 'Pivot', shortcut: 'I', icon: Crosshair, group: 'deform' },
  { id: 'BON', label: 'Bones', icon: Bone, group: 'deform' },
  { id: 'LIQ', label: 'Liquify', icon: Waves, group: 'deform' },
  { id: 'SPD', label: 'Pull', icon: Spline, group: 'deform' },
  { id: 'MWP', label: 'Mesh Warp', icon: GitBranch, group: 'deform' },
  { id: '360', label: '360° Studio', icon: RotateCw, group: 'deform' },
  { id: '3DM', label: '3D Models', icon: Box, group: 'deform' },

  // NEW PRO TOOLS: Camera Rig, Particle FX, Vector Booleans, 100k Hyper-Engine Benchmark
  { id: 'CAM', label: 'Camera Rig', shortcut: 'C', icon: Camera, group: 'pro', accent: 'text-sky-400' },
  { id: 'PRT', label: 'Particle FX', icon: Flame, group: 'pro', accent: 'text-orange-400' },
  { id: 'BOL', label: 'Booleans', icon: Combine, group: 'pro', accent: 'text-emerald-400' },
  { id: 'HYP', label: '100k Engine', icon: Gauge, group: 'pro', accent: 'text-amber-400' },

  // Viewport Navigation
  { id: 'ZOM', label: 'Zoom / Pan', shortcut: 'Z', icon: ZoomIn, group: 'view' },
  { id: 'PAN', label: 'Hand Pan', shortcut: 'H', icon: Move, group: 'view' },
];

export default function Toolbar({ activeTool, setActiveTool, collapsed, setCollapsed }: ToolbarProps) {
  return (
    <aside
      className={`h-full bg-neutral-900 border-r border-neutral-800 flex flex-col shrink-0 select-none z-20 transition-all duration-150 ${
        collapsed ? 'w-14' : 'w-20 sm:w-22'
      }`}
    >
      <div className="flex items-center justify-between px-2 py-2 border-b border-neutral-800">
        {!collapsed && (
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500 truncate">
            Tools
          </span>
        )}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer mx-auto"
          title={collapsed ? 'Expand Toolbar' : 'Collapse Toolbar'}
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-2 px-1.5 space-y-1">
        {TOOLS.map((tool, idx) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          const prevGroup = idx > 0 ? TOOLS[idx - 1].group : tool.group;
          const showDivider = idx > 0 && prevGroup !== tool.group;

          return (
            <React.Fragment key={tool.id}>
              {showDivider && <div className="h-px bg-neutral-800 my-1.5 mx-1" />}
              <button
                type="button"
                onClick={() => setActiveTool(tool.id)}
                title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`}
                className={`w-full flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-500 text-neutral-950 border-amber-400 shadow-md'
                    : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-transparent hover:border-neutral-700'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-neutral-950 stroke-[2.6]' : tool.accent || 'text-neutral-300'
                  }`}
                />
                {!collapsed && (
                  <span
                    className={`text-[10px] font-bold leading-tight truncate max-w-full ${
                      isActive ? 'text-neutral-950' : 'text-neutral-400'
                    }`}
                  >
                    {tool.label}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {!collapsed && (
        <div className="px-2 py-2 border-t border-neutral-800 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-neutral-500">
            <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">Hyper WebGL2</span>
          </div>
        </div>
      )}
    </aside>
  );
}
