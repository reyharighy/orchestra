import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageToast } from "@/components/page-toast";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { eyebrowClass, titleClass } from "@/components/ui/type";
import { getOrgRole } from "@/lib/auth/authorization";
import { normalizeEmail } from "@/lib/auth/credentials";
import {
  INVALID_OR_EXPIRED_INVITATION_MESSAGE,
  getInvitationPreview,
} from "@/lib/auth/invitations";
import { getSession } from "@/lib/auth/session";
import { formatDateTimeUtc } from "@/lib/format-date";

import { acceptInvitationAction } from "../../dashboard/actions";
import { ActionForm } from "../../dashboard/action-form";

export type InvitationContentProps = {
  token: string;
};

function InvitationUnavailable() {
  return (
    <div className="space-y-4">
      <PageToast kind="error" message={INVALID_OR_EXPIRED_INVITATION_MESSAGE} />
      <p className={eyebrowClass}>Organization invitation</p>
      <h1 className={titleClass}>Invitation unavailable</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        {INVALID_OR_EXPIRED_INVITATION_MESSAGE}
      </p>
      <div className="flex flex-col gap-2 border-t border-border pt-4 text-sm">
        <Link
          href="/sign-in-or-create"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Go to sign in or create account
        </Link>
        <Link
          href="/"
          className="font-medium text-muted-foreground underline underline-offset-4"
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
        <p className={eyebrowClass}>Organization invitation</p>
        <h1 className={titleClass}>Sign in with the invited email</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          This invitation was sent to{" "}
          <span className="font-medium text-foreground">
            {preview.invitation.email}
          </span>
          , but you are signed in as{" "}
          <span className="font-medium text-foreground">
            {session.user.email}
          </span>
          . Sign out, then open this invitation link again and sign in with the
          invited email.
        </p>
        <div className="border-t border-border pt-4">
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
          <p className={eyebrowClass}>Organization invitation</p>
          <h1 className={titleClass}>Invitation no longer active</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            This invitation was already accepted, but you are no longer a member
            of{" "}
            <span className="font-medium text-foreground">
              {preview.organizationName}
            </span>
            . Ask an organization admin to send a new invitation.
          </p>
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <p className={eyebrowClass}>Organization invitation</p>
        <h1 className={titleClass}>Invitation already accepted</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          This invitation was already accepted to join{" "}
          <span className="font-medium text-foreground">
            {preview.organizationName}
          </span>{" "}
          as{" "}
          <span className="font-medium text-foreground">
            {session.user.email}
          </span>
          .
        </p>
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    );
  }

  const expiresAt = preview.invitation.expiresAt;

  return (
    <div className="space-y-5">
      <div>
        <p className={eyebrowClass}>Organization invitation</p>
        <h1 className={`mt-3 ${titleClass}`}>
          Join {preview.organizationName}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Review the invitation details below. Accepting is explicit and adds
          you to the organization as a member.
        </p>
      </div>

      <dl className="border-t border-border text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3">
          <dt className={eyebrowClass}>Organization</dt>
          <dd className="font-medium">{preview.organizationName}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3">
          <dt className={eyebrowClass}>Invited by</dt>
          <dd>
            {preview.inviterName}
            {preview.inviterEmail ? ` (${preview.inviterEmail})` : ""}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3">
          <dt className={eyebrowClass}>Invited email</dt>
          <dd>{preview.invitation.email}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3">
          <dt className={eyebrowClass}>Status</dt>
          <dd>Pending · Expires {formatDateTimeUtc(expiresAt)}</dd>
        </div>
      </dl>

      <p className="text-xs leading-5 text-muted-foreground">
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
