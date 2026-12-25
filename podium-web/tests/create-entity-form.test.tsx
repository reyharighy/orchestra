import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ActionState } from "../src/app/dashboard/actions";
import { CreateEntityForm } from "../src/app/dashboard/create-entity-form";

describe("CreateEntityForm", () => {
  it("submits the form through the action and resets after success", async () => {
    const action = vi.fn(
      async (
        _state: ActionState,
        formData: FormData,
      ): Promise<ActionState> => ({
        status: "success",
        message: `Created ${String(formData.get("name"))}`,
        nonce: 1,
      }),
    );

    render(
      <CreateEntityForm
        action={action}
        hiddenField="organizationId"
        hiddenValue="org_123"
        label="Workspace name"
        placeholder="e.g. Research"
        submitLabel="Create workspace"
        pendingLabel="Creating…"
      />,
    );

    const input = screen.getByLabelText("Workspace name");
    fireEvent.change(input, { target: { value: "Research" } });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Created Research");
    });
    expect(action).toHaveBeenCalledTimes(1);

    const submittedForm = action.mock.calls[0][1];
    expect(submittedForm.get("organizationId")).toBe("org_123");
    expect(submittedForm.get("name")).toBe("Research");

    await waitFor(() => {
      expect(input).toHaveValue("");
    });
  });

  it("shows action errors", async () => {
    const action = async (): Promise<ActionState> => ({
      status: "error",
      message: "A workspace with this name already exists in the organization.",
      nonce: 1,
    });

    render(
      <CreateEntityForm
        action={action}
        hiddenField="organizationId"
        hiddenValue="org_123"
        label="Workspace name"
        placeholder="e.g. Research"
        submitLabel="Create workspace"
        pendingLabel="Creating…"
      />,
    );

    fireEvent.change(screen.getByLabelText("Workspace name"), {
      target: { value: "Research" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already exists",
    );
  });
});
