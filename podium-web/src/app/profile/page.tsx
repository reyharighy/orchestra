import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { AppShellSkeleton } from "@/components/app-shell-frame";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { getUserProfile } from "@/lib/auth/profile";
import { getConfiguredSocialProviders } from "@/lib/auth/providers/config";
import { requireSession } from "@/lib/auth/session";
import { getShellViewData } from "@/lib/auth/shell";

import { ChangePasswordForm } from "./change-password-form";
import { LinkedAccounts } from "./linked-accounts";
import { LinkFeedback } from "./link-feedback";
import { ProfileNameForm } from "./profile-name-form";
import { SetPasswordSection } from "./set-password-section";

type ProfileSearchParams = Promise<{
  linked?: string | string[];
  error?: string | string[];
}>;

async function ProfileContent({
  searchParams,
}: {
  searchParams: ProfileSearchParams;
}) {
  await io();
  const session = await requireSession();
  const [profile, params, shell] = await Promise.all([
    getUserProfile(session.user.id),
    searchParams,
    getShellViewData(session),
  ]);
  const configuredProviders = getConfiguredSocialProviders();

  if (!profile) {
    redirect("/sign-in-or-create");
  }

  return (
    <AppShell data={shell}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <PageHeader
          eyebrow="Account"
          title="Profile"
          description="Manage your display name, linked sign-in accounts, and password."
        />

        <div className="mt-8 grid gap-10">
          <LinkFeedback linked={params.linked} error={params.error} />

          <Section title="Profile details">
            <dl className="text-sm">
              <div className="flex flex-wrap gap-x-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd>{profile.email}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <ProfileNameForm currentName={profile.name} />
            </div>
          </Section>

          <LinkedAccounts
            providers={profile.providers}
            configuredProviders={configuredProviders}
          />

          <Section title="Password">
            {profile.hasPassword ? (
              <ChangePasswordForm email={profile.email} />
            ) : (
              <SetPasswordSection />
            )}
          </Section>
        </div>
      </div>
    </AppShell>
  );
}

export default function ProfilePage({
  searchParams,
}: {
  searchParams: ProfileSearchParams;
}) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <ProfileContent searchParams={searchParams} />
    </Suspense>
  );
}
