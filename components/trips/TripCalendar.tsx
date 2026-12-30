import type { Location } from '@/types';
import { locationColor, textColorOn } from '@/lib/colors';
import { formatDay, type Night } from '@/lib/trips';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface TripCalendarProps {
  nights: Night[];
  locations: Location[];
  today: string;
  selection: { from: string; to: string } | null;
  onSelect: (date: string) => void;
}

export const TripCalendar = ({
  nights,
  locations,
  today,
  selection,
  onSelect,
}: TripCalendarProps) => {
  const months = new Map<string, Night[]>();
  for (const night of nights) {
    const month = night.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), night]);
  }

  return (
    <div className="space-y-5">
      {[...months].map(([month, days]) => (
        <section key={month}>
          <h3 className="mb-2 font-semibold">
            {formatDay(days[0].date, { day: undefined, month: 'long', year: 'numeric' })}
          </h3>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((weekday) => (
              <span
                key={weekday}
                className="text-center text-xs text-gray-600 dark:text-gray-400"
                aria-hidden="true"
              >
                {weekday}
              </span>
            ))}
            {Array.from({ length: new Date(days[0].date).getUTCDay() }, (_, index) => (
              <span key={index} />
            ))}
            {days.map(({ date, locationId, status }) => {
              const location = locations.find(({ id }) => id === locationId);
              const color = location && locationColor(location);
              const planned = status === 'planned';
              const selected = !!selection && date >= selection.from && date <= selection.to;
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${formatDay(date, { month: 'long' })}, ${location ? location.name : 'not logged'}${planned ? ', planned' : ''}${date === today ? ', today' : ''}`}
                  onClick={() => onSelect(date)}
                  className={cn(
                    'aspect-square min-h-11 w-full rounded-lg border text-sm tabular-nums leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500',
                    !location && 'border-gray-200 dark:border-gray-700',
                    planned && 'border-2 border-dashed',
                    date === today && 'font-bold underline decoration-2 underline-offset-2',
                    selected &&
                      'ring-2 ring-gray-900 ring-offset-1 dark:ring-white dark:ring-offset-gray-900'
                  )}
                  style={
                    color
                      ? planned
                        ? { borderColor: color }
                        : { backgroundColor: color, borderColor: color, color: textColorOn(color) }
                      : undefined
                  }
                >
                  {Number(date.slice(8))}
                  {location && <span className="block text-[11px]">{[...location.name][0]}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
