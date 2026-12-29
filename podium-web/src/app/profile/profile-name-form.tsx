"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { textFieldClass } from "@/components/ui/type";
import { useToast } from "@/components/ui/toast-provider";

import { updateProfileNameAction } from "./actions";

export function ProfileNameForm({ currentName }: { currentName: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(currentName);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);

    try {
      const result = await updateProfileNameAction({ name });
      if (result.status === "error") {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      router.refresh();
    } catch {
      toast.error("We couldn't update your profile. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid max-w-md gap-4">
      <label className="grid gap-1.5 text-sm">
        Display name
        <input
          id="profile-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={pending}
          className={textFieldClass}
        />
      </label>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save name"}
        </Button>
      </div>
    </form>
  );
}
