import type { Location } from '@/types';
import { locationColor } from '@/lib/colors';
import { formatRange, type Night } from '@/lib/trips';
import { cn } from '@/lib/utils';

interface TripTimelineProps {
  nights: Night[];
  locations: Location[];
}

export const TripTimeline = ({ nights, locations }: TripTimelineProps) => {
  const runs: (Pick<Night, 'locationId' | 'status'> & {
    from: string;
    to: string;
    length: number;
  })[] = [];
  for (const { date, locationId, status } of nights) {
    const last = runs.at(-1);
    if (last?.locationId === locationId && last.status === status) {
      last.to = date;
      last.length += 1;
    } else {
      runs.push({ locationId, status, from: date, to: date, length: 1 });
    }
  }

  const details = runs.map((run) => {
    const location = locations.find(({ id }) => id === run.locationId);
    const planned = run.status === 'planned' ? ' (planned)' : '';
    return {
      ...run,
      color: location && locationColor(location),
      label: `${location ? location.name : 'Not logged'}${planned}, ${formatRange(run.from, run.to)}`,
    };
  });

  // With many short stays, gaps and borders would leave no room for the colors
  const dense = runs.length > 40;
  const emptyClass = dense
    ? 'bg-gray-300 dark:bg-gray-600'
    : 'rounded-sm border border-dashed border-gray-400 dark:border-gray-500';

  return (
    <div
      role="img"
      aria-label={`Timeline: ${details.map((run) => run.label).join('; ')}`}
      className={`flex h-3.5 ${dense ? '' : 'gap-0.5'}`}
    >
      {details.map((run) => (
        <span
          key={run.from}
          title={run.label}
          className={cn(
            'min-w-0',
            !run.color && emptyClass,
            run.color && !dense && 'rounded-sm',
            run.status === 'planned' && 'opacity-50'
          )}
          style={{ flex: `${run.length} 1 0`, backgroundColor: run.color }}
        />
      ))}
    </div>
  );
};
