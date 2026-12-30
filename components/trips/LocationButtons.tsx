import type { Location } from '@/types';
import { locationColor, textColorOn } from '@/lib/colors';

interface LocationButtonsProps {
  locations: Location[];
  onPick: (locationId: string) => void;
  disabled?: boolean;
}

export const LocationButtons = ({ locations, onPick, disabled }: LocationButtonsProps) => (
  <>
    {locations.map((location) => {
      const backgroundColor = locationColor(location);
      return (
        <button
          key={location.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(location.id)}
          className="min-h-12 min-w-0 flex-[1_1_140px] break-words rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60"
          style={{ backgroundColor, color: textColorOn(backgroundColor) }}
        >
          {location.name}
        </button>
      );
    })}
  </>
);
