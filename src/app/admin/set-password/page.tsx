import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_LINK_COOKIE,
  memberForPasswordLink,
  type PasswordLinkMember,
} from "@/lib/admin-password-link";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose your password",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  length: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  match: "The two passwords are not the same. Type them again.",
};

/** Opened from the emailed link. Opening it changes nothing, so an email scanner cannot use the link up. */
export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams?: { error?: string };
}) {
  let member: PasswordLinkMember | null = null;
  let unavailable = false;
  try {
    member = await memberForPasswordLink(getServiceClient(), cookies().get(PASSWORD_LINK_COOKIE)?.value);
  } catch {
    unavailable = true;
  }
  const error = searchParams?.error ? ERRORS[searchParams.error] : undefined;

  if (!member) {
    return (
      <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
        <div className="card w-full max-w-sm p-6 sm:p-8">
          <p className="eyebrow">Admin</p>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {unavailable ? "Try again in a minute" : "This link no longer works"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {unavailable
              ? "We could not check your link just now."
              : "A link works once and lasts one hour. Ask for a new one on the sign-in page."}
          </p>
          <Link href="/admin" className="btn-primary mt-5 w-full">
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
      <form method="post" action="/api/admin/set-password" className="card w-full max-w-sm p-6 sm:p-8">
        <p className="eyebrow">Admin</p>
        <h1 className="mt-2 text-2xl font-bold text-white">Choose your password</h1>
        <p className="mt-2 text-sm text-slate-400">
          For {member.name}. Use at least {MIN_PASSWORD_LENGTH} characters, and don&apos;t share it with anyone.
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}
        <label htmlFor="set-email" className="label mt-5">
          Email
        </label>
        <input id="set-email" type="email" className="input" autoComplete="username" value={member.email} readOnly />
        <label htmlFor="set-password" className="label mt-4">
          New password
        </label>
        <input
          id="set-password"
          name="password"
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          required
        />
        <label htmlFor="set-confirm" className="label mt-4">
          Type it again
        </label>
        <input
          id="set-confirm"
          name="confirm"
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          required
        />
        <button type="submit" className="btn-primary mt-5 w-full">
          Save password
        </button>
      </form>
    </div>
  );
}
