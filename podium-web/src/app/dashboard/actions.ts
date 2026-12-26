"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { getAuth } from "@/lib/auth";
import {
  AuthorizationError,
  NameConflictError,
  createProjectForUser,
  createWorkspaceForUser,
} from "@/lib/auth/authorization";
import { EntityValidationError } from "@/lib/entities";

export type ActionState = {
  status: "idle" | "error" | "success";
  message: string;
  nonce: number;
};

function errorState(message: string): ActionState {
  return { status: "error", message, nonce: Date.now() };
}

function successState(message: string): ActionState {
  return { status: "success", message, nonce: Date.now() };
}

async function getCurrentUserId(): Promise<string | null> {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });
  return session?.user.emailVerified ? session.user.id : null;
}

export async function createWorkspaceAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await getCurrentUserId();
  if (!userId) {
    return errorState("Your session has expired. Please sign in again.");
  }

  const organizationId = formData.get("organizationId");
  if (typeof organizationId !== "string" || !organizationId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const workspace = await createWorkspaceForUser(
      userId,
      organizationId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Workspace “${workspace.name}” created.`);
  } catch (error) {
    if (
      error instanceof EntityValidationError ||
      error instanceof AuthorizationError ||
      error instanceof NameConflictError
    ) {
      return errorState(error.message);
    }
    throw error;
  }
}

export async function createProjectAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await getCurrentUserId();
  if (!userId) {
    return errorState("Your session has expired. Please sign in again.");
  }

  const workspaceId = formData.get("workspaceId");
  if (typeof workspaceId !== "string" || !workspaceId) {
    return errorState(
      "This form is out of date. Refresh the page and try again.",
    );
  }

  try {
    const project = await createProjectForUser(
      userId,
      workspaceId,
      formData.get("name"),
    );
    revalidatePath("/dashboard");
    return successState(`Project “${project.name}” created.`);
  } catch (error) {
    if (
      error instanceof EntityValidationError ||
      error instanceof AuthorizationError ||
      error instanceof NameConflictError
    ) {
      return errorState(error.message);
    }
    throw error;
  }
}
