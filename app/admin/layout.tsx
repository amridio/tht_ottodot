import Link from "next/link";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-6xl mx-auto flex">
      <aside className="w-56 shrink-0 border-r border-neutral-200 dark:border-neutral-800 min-h-[calc(100vh-56px)] px-4 py-6 hidden sm:block">
        <div className="text-xs font-medium text-neutral-400 uppercase tracking-wide px-2 mb-2">
          Admin
        </div>
        <nav className="space-y-1 text-sm">
          <Link
            href="/admin"
            className="block rounded-lg px-2 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
          >
            Trial classes
          </Link>
        </nav>
      </aside>
      <main className="flex-1 px-6 py-8 min-w-0">{children}</main>
    </div>
  );
}
