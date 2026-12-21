"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthScreen({ mode = "signin" }: { mode?: "signin" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const endpoint = isSignup ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email";
    const body = isSignup
      ? { name: String(form.get("name")), email: String(form.get("email")), password: String(form.get("password")) }
      : { email: String(form.get("email")), password: String(form.get("password")) };
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
      const payload = await response.json().catch(() => null) as { message?: string; error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.message ?? payload?.error?.message ?? "Sign-in could not be completed.");
      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center px-4 py-8 sm:px-6">
      <Card className="w-full max-w-md rounded-3xl border-border bg-card shadow-sm">
        <CardContent className="p-6 sm:p-8">
          <Link href="/" className="inline-flex min-h-11 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck aria-hidden="true" className="size-5" /></span>
            <span className="font-semibold">Surakshit SOS</span>
          </Link>
          <h1 className="mt-7 text-2xl font-semibold tracking-tight">{isSignup ? "Create a resident account" : "Sign in to Surakshit SOS"}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{isSignup ? "New accounts start as residents. Verifier and coordinator access is assigned by an administrator." : "Your role controls which review and verification tools are available."}</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {isSignup ? <div className="space-y-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" autoComplete="name" minLength={2} maxLength={120} required /></div> : null}
            <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
            <div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" autoComplete={isSignup ? "new-password" : "current-password"} minLength={12} required /><p className="text-xs text-muted-foreground">Use at least 12 characters.</p></div>
            {error ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
            <Button className="min-h-11 w-full" disabled={busy}>{busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}</Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {isSignup ? "Already registered? " : "New to Surakshit SOS? "}
            <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={isSignup ? "/sign-in" : "/sign-up"}>{isSignup ? "Sign in" : "Create an account"}</Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
