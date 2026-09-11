import { signOut } from '@/lib/actions';

export default function NotAdminPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-bold tracking-tight">Admins only</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This account is signed in but is not an admin. Use the mobile app instead, or ask an
          existing admin to promote your account.
        </p>
        <form action={signOut}>
          <button className="mt-6 rounded-xl bg-secondary px-4 py-2.5 text-sm font-semibold transition hover:bg-accent">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
