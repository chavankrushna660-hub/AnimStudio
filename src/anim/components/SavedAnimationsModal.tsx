import React, { useState, useEffect } from 'react';
import { X, Save, Trash2, FolderOpen, Clock } from 'lucide-react';
import {
  listSavedAnimations,
  saveAnimationToSlot,
  deleteAnimationSlot,
  SavedAnimationRecord,
} from '../utils/database';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: string | null;
  currentProjectData: any;
  onLoadProject: (data: any) => void;
  onNotification: (msg: { type: 'success' | 'info' | 'error'; message: string }) => void;
}

export default function SavedAnimationsModal({
  isOpen,
  onClose,
  currentUser,
  currentProjectData,
  onLoadProject,
  onNotification,
}: Props) {
  const userKey = currentUser || 'guest';
  const [saves, setSaves] = useState<SavedAnimationRecord[]>([]);
  const [projectName, setProjectName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSaves(listSavedAnimations(userKey));
    }
  }, [isOpen, userKey]);

  if (!isOpen) return null;

  const handleSave = () => {
    const rec = saveAnimationToSlot(userKey, projectName || `Scene ${saves.length + 1}`, currentProjectData);
    setSaves(listSavedAnimations(userKey));
    setProjectName('');
    onNotification({ type: 'success', message: `Saved "${rec.name}" to local database.` });
  };

  const handleDelete = (id: string) => {
    deleteAnimationSlot(userKey, id);
    setSaves(listSavedAnimations(userKey));
    onNotification({ type: 'info', message: 'Deleted saved animation slot.' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden text-neutral-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800 bg-neutral-950/70">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-400" />
            <h3 className="font-black text-sm uppercase tracking-wider text-white">
              Saved Animations Database ({saves.length}/10)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Project title..."
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Slot
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2">
            {saves.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
                No saved animations yet. Enter a name above and save your current project.
              </div>
            ) : (
              saves.map(rec => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-neutral-950/80 border border-neutral-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{rec.name}</p>
                    <p className="text-[11px] text-neutral-500 tabular-nums">
                      {new Date(rec.savedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadProject(rec.projectData);
                        onClose();
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec.id)}
                      className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-900/60 text-neutral-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
