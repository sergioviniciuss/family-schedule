import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import Link from 'next/link';
import { SignOutButton } from '@/components/auth/SignOutButton';

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <nav className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <Link
                href="/trips"
                className="hidden text-xl font-bold sm:block text-gray-900 dark:text-gray-100"
              >
                Family Schedule
              </Link>
              <div className="ml-2 flex sm:ml-10 sm:space-x-4">
                <Link
                  href="/trips"
                  className="px-2 py-3 sm:px-3 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  Trips
                </Link>
                <Link
                  href="/locations"
                  className="px-2 py-3 sm:px-3 rounded-md text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  Locations
                </Link>
              </div>
            </div>
            <div className="flex items-center">
              <span className="hidden text-sm text-gray-600 dark:text-gray-400 mr-4 md:inline">
                {session.user.email}
              </span>
              <SignOutButton />
            </div>
          </div>
        </div>
      </nav>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
    </div>
  );
}

