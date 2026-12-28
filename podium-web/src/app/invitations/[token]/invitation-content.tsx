import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageToast } from "@/components/page-toast";
import { SignOutButton } from "@/components/sign-out-button";
import { getOrgRole } from "@/lib/auth/authorization";
import { normalizeEmail } from "@/lib/auth/credentials";
import {
  INVALID_OR_EXPIRED_INVITATION_MESSAGE,
  getInvitationPreview,
} from "@/lib/auth/invitations";
import { getSession } from "@/lib/auth/session";

import { acceptInvitationAction } from "../../dashboard/actions";
import { ActionForm } from "../../dashboard/action-form";

export type InvitationContentProps = {
  token: string;
};

function InvitationUnavailable() {
  return (
    <div className="space-y-4">
      <PageToast kind="error" message={INVALID_OR_EXPIRED_INVITATION_MESSAGE} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Organization invitation
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Invitation unavailable
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {INVALID_OR_EXPIRED_INVITATION_MESSAGE}
        </p>
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <Link
          href="/sign-in-or-create"
          className="font-medium text-slate-950 underline-offset-2 hover:underline"
        >
          Go to sign in or create account
        </Link>
        <Link
          href="/"
          className="font-medium text-slate-600 underline-offset-2 hover:text-slate-950 hover:underline"
        >
          Back home
        </Link>
      </div>
    </div>
  );
}

export async function InvitationContent({ token }: InvitationContentProps) {
  await io();
  const preview = await getInvitationPreview(token);

  if (preview.status === "invalid_or_expired") {
    return <InvitationUnavailable />;
  }

  const session = await getSession();
  if (!session || !session.user.emailVerified) {
    const next = `/invitations/${token}`;
    redirect(
      `/sign-in-or-create?email=${encodeURIComponent(preview.invitation.email)}&next=${encodeURIComponent(next)}`,
    );
  }

  if (
    normalizeEmail(session.user.email) !==
    normalizeEmail(preview.invitation.email)
  ) {
    return (
      <div className="space-y-4">
        <PageToast
          kind="error"
          message={`This invitation was sent to ${preview.invitation.email}.`}
        />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Organization invitation
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Sign in with the invited email
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            This invitation was sent to{" "}
            <span className="font-medium">{preview.invitation.email}</span>, but
            you are signed in as{" "}
            <span className="font-medium">{session.user.email}</span>. Sign out,
            then open this invitation link again and sign in with the invited
            email.
          </p>
        </div>
        <div>
          <SignOutButton />
        </div>
      </div>
    );
  }

  if (preview.status === "accepted") {
    const currentRole = await getOrgRole(
      session.user.id,
      preview.invitation.organizationId,
    );
    if (!currentRole) {
      return (
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Organization invitation
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
              Invitation no longer active
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This invitation was already accepted, but you are no longer a
              member of{" "}
              <span className="font-medium">{preview.organizationName}</span>.
              Ask an organization admin to send a new invitation.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Go to dashboard
          </Link>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Organization invitation
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Invitation already accepted
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            This invitation was already accepted to join{" "}
            <span className="font-medium">{preview.organizationName}</span> as{" "}
            <span className="font-medium">{session.user.email}</span>.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          Go to dashboard
        </Link>
      </div>
    );
  }

  const expiresAt = preview.invitation.expiresAt;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Organization invitation
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Join {preview.organizationName}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Review the invitation details below. Accepting is explicit and adds
          you to the organization as a member.
        </p>
      </div>

      <dl className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Organization
          </dt>
          <dd className="mt-0.5 font-medium text-slate-900">
            {preview.organizationName}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Invited by
          </dt>
          <dd className="mt-0.5 text-slate-900">
            {preview.inviterName}
            {preview.inviterEmail ? ` (${preview.inviterEmail})` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Invited email
          </dt>
          <dd className="mt-0.5 text-slate-900">{preview.invitation.email}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Status
          </dt>
          <dd className="mt-0.5 text-slate-900">
            Pending · Expires {expiresAt.toISOString()}
          </dd>
        </div>
      </dl>

      <p className="text-xs leading-5 text-slate-500">
        Organization membership does not grant workspace, project, or team
        access by itself. An organization owner or admin can assign a workspace
        admin role after you join.
      </p>

      <ActionForm
        action={acceptInvitationAction}
        hiddenFields={{ token }}
        fields={[]}
        submitLabel="Accept invitation"
        pendingLabel="Joining…"
        resetOnSuccess={false}
      />
    </div>
  );
}
