import Link from "next/link";

import { BrandMark } from "@/components/brand-mark";

import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen flex-col bg-slate-50">
      <header className="mx-auto flex min-h-[76px] w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <BrandMark />
        <Link
          href="/"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-950"
        >
          Back home
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center px-4 pb-16 pt-4 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Password help
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
              Forgot your password?
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Enter your email and we&apos;ll send a link to reset your password
              if password sign-in is active for that account.
            </p>
          </div>

          <ForgotPasswordForm />
        </div>
      </div>
    </main>
  );
}
