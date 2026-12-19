"use client";

import { Alert, Button, Field, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthShell } from "../../components/auth-shell.tsx";
import { errorMessage } from "../../lib/api.ts";
import { type SignUpValues, signUp, signUpSchema } from "../../lib/auth.ts";

export default function SignUpPage() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await signUp(values);
      router.replace("/restaurants");
    } catch (error) {
      setFailure(errorMessage(error));
    }
  });

  return (
    <AuthShell
      title="Créer un compte"
      footer={
        <>
          Déjà un compte ?{" "}
          <Link href="/connexion" className="font-semibold text-brand hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {failure !== null ? <Alert>{failure}</Alert> : null}
        <Field id="name" label="Nom complet" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            aria-invalid={errors.name !== undefined}
            {...form.register("name")}
          />
        </Field>
        <Field id="email" label="E-mail" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={errors.email !== undefined}
            {...form.register("email")}
          />
        </Field>
        <Field
          id="password"
          label="Mot de passe"
          error={errors.password?.message}
          hint="10 caractères minimum."
        >
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.password !== undefined}
            {...form.register("password")}
          />
        </Field>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Création…" : "Créer mon compte"}
        </Button>
      </form>
    </AuthShell>
  );
}
