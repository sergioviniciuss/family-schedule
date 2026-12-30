import Link from 'next/link';

export const TripNotFound = () => (
  <div className="py-8 text-center">
    <p>This trip does not exist.</p>
    <Link href="/trips" className="inline-block py-3 text-blue-700 dark:text-blue-300">
      All trips
    </Link>
  </div>
);
