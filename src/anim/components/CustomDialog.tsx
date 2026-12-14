import React, { useState, useEffect } from 'react';

export interface CustomDialogConfig {
  isOpen?: boolean;
  type?: 'alert' | 'confirm' | 'prompt';
  title?: string;
  message?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: (val?: string) => void;
  onCancel?: () => void;
}

export default function CustomDialog({ config }: { config: CustomDialogConfig | null }) {
  const [inputVal, setInputVal] = useState('');

  useEffect(() => {
    setInputVal(config?.defaultValue || '');
  }, [config]);

  if (!config || !config.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl p-5 text-neutral-100 space-y-4">
        <h3 className="text-sm font-bold text-white">{config.title || 'AnimStudio'}</h3>
        {config.message && (
          <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-line">{config.message}</p>
        )}
        {config.type === 'prompt' && (
          <input
            type="text"
            value={inputVal}
            onChange={e => setInputVal(e.target.value)}
            autoFocus
            className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-700 text-sm text-white outline-none focus:border-amber-500"
          />
        )}
        <div className="flex items-center justify-end gap-2 pt-2">
          {config.type !== 'alert' && (
            <button
              type="button"
              onClick={() => config.onCancel?.()}
              className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold cursor-pointer"
            >
              {config.cancelLabel || 'Cancel'}
            </button>
          )}
          <button
            type="button"
            onClick={() => config.onConfirm?.(config.type === 'prompt' ? inputVal : undefined)}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold cursor-pointer"
          >
            {config.confirmLabel || 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
