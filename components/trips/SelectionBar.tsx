import type { Location } from '@/types';
import { countNights, formatNights, formatRange } from '@/lib/trips';
import { LocationButtons } from './LocationButtons';

export interface Selection {
  from: string;
  to: string;
  /** False after the first tap, while the last night can still be chosen */
  complete: boolean;
}

interface SelectionBarProps {
  selection: Selection;
  locations: Location[];
  loggedCount: number;
  today: string;
  saving: boolean;
  error: string | null;
  onPick: (locationId: string | null) => void;
  onCancel: () => void;
}

export const SelectionBar = ({
  selection: { from, to, complete },
  locations,
  loggedCount,
  today,
  saving,
  error,
  onPick,
  onCancel,
}: SelectionBarProps) => {
  let hint = from > today ? 'Where will she sleep?' : 'Where did she sleep?';
  if (!complete) hint = 'Tap another day to select more nights, or choose a location.';
  if (loggedCount > 0) {
    const warning = `${formatNights(loggedCount)} already logged here will be replaced.`;
    hint = complete ? warning : `${warning} Tap another day to select more.`;
  }

  return (
    <div
      role="region"
      aria-label="Selected nights"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(0,0,0,0.2)] dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="mx-auto max-w-lg">
        <div className="flex items-start justify-between gap-3">
          <div aria-live="polite">
            <p className="font-semibold">
              {formatRange(from, to)} · {formatNights(countNights(from, to))}
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-400">{hint}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="-mr-2 -mt-2 min-h-11 px-2 text-sm text-blue-700 dark:text-blue-300"
          >
            Cancel
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className="-mx-1 mt-2 flex max-h-44 flex-wrap gap-2 overflow-y-auto p-1">
          <LocationButtons locations={locations} onPick={onPick} disabled={saving} />
          {loggedCount > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onPick(null)}
              className="min-h-12 flex-[1_1_140px] rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-60 dark:border-gray-600"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
