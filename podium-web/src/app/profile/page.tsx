import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { getUserProfile } from "@/lib/auth/profile";
import { getConfiguredSocialProviders } from "@/lib/auth/providers/config";
import { requireSession } from "@/lib/auth/session";

import { ChangePasswordForm } from "./change-password-form";
import { LinkedAccounts } from "./linked-accounts";
import { LinkFeedback } from "./link-feedback";
import { ProfileNameForm } from "./profile-name-form";
import { SetPasswordSection } from "./set-password-section";

type ProfileSearchParams = Promise<{
  linked?: string | string[];
  error?: string | string[];
}>;

function ProfileSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
      <div className="mt-6 h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="mt-4 h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

async function ProfileContent({
  searchParams,
}: {
  searchParams: ProfileSearchParams;
}) {
  const session = await requireSession();
  const [profile, params] = await Promise.all([
    getUserProfile(session.user.id),
    searchParams,
  ]);
  const configuredProviders = getConfiguredSocialProviders();

  if (!profile) {
    redirect("/sign-in-or-create");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader
        user={{ name: profile.name, email: profile.email }}
        current="profile"
      />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Account
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Profile
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Manage your display name and how you sign in to Podium.
          </p>
        </div>

        <div className="mt-8 space-y-4">
          <LinkFeedback linked={params.linked} error={params.error} />

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-slate-950">Account</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex flex-wrap gap-x-2">
                <dt className="font-medium text-slate-500">Email</dt>
                <dd className="text-slate-900">{profile.email}</dd>
              </div>
            </dl>
            <div className="mt-5 border-t border-slate-100 pt-5">
              <ProfileNameForm currentName={profile.name} />
            </div>
          </section>

          <LinkedAccounts
            providers={profile.providers}
            configuredProviders={configuredProviders}
          />

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-slate-950">Password</h2>
            <div className="mt-3">
              {profile.hasPassword ? (
                <ChangePasswordForm email={profile.email} />
              ) : (
                <SetPasswordSection />
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function ProfilePage({
  searchParams,
}: {
  searchParams: ProfileSearchParams;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
