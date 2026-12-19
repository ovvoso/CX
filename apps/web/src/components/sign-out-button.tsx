"use client";

import { Button } from "@cx/ui";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "../lib/auth.ts";

export function SignOutButton() {
  const router = useRouter();
  const client = useQueryClient();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={async () => {
        await signOut();
        client.clear();
        router.replace("/connexion");
      }}
    >
      <LogOut size={18} aria-hidden="true" />
      Se déconnecter
    </Button>
  );
}
