import { redirect } from 'next/navigation';

// The dashboard became the trips page; keep old bookmarks working
export default function DashboardPage() {
  redirect('/trips');
}
