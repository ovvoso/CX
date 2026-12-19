import {
  type AddPaymentInput,
  type CreateOrderInput,
  cashSessionSchema,
  deviceStaffMemberSchema,
  menuSchema,
  type OpenCashSessionInput,
  orderSchema,
} from "@cx/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ApiClientError, posRequest } from "./api.ts";
import { useSession } from "./session.ts";

function useToken(): string {
  return useSession((state) => state.token) ?? "";
}

/** Personnel actif de la caisse, avec les PIN hachés (docs/06). */
export function useDeviceStaff() {
  const token = useToken();
  return useQuery({
    queryKey: ["device", "staff"],
    enabled: token !== "",
    queryFn: () => posRequest(token, "/v1/device/staff", z.array(deviceStaffMemberSchema)),
  });
}

/** Menu de la caisse : catégories actives, produits disponibles. */
export function useMenu() {
  const token = useToken();
  return useQuery({
    queryKey: ["device", "menu"],
    queryFn: () => posRequest(token, "/v1/device/menu", menuSchema),
  });
}

const sessionKey = ["device", "cash-session"] as const;

/** Session de caisse ouverte, ou `null` s'il faut d'abord ouvrir la caisse. */
export function useCashSession() {
  const token = useToken();
  return useQuery({
    queryKey: sessionKey,
    queryFn: async () => {
      try {
        return await posRequest(token, "/v1/device/cash-sessions/current", cashSessionSchema);
      } catch (error) {
        if (error instanceof ApiClientError && error.code === "NO_OPEN_CASH_SESSION") {
          return null;
        }
        throw error;
      }
    },
  });
}

export function useOpenCashSession() {
  const token = useToken();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: OpenCashSessionInput) =>
      posRequest(token, "/v1/device/cash-sessions", cashSessionSchema, {
        method: "POST",
        body: input,
      }),
    onSuccess: (session) => client.setQueryData(sessionKey, session),
  });
}

export function useCreateOrder() {
  const token = useToken();
  return useMutation({
    mutationFn: (input: CreateOrderInput) =>
      posRequest(token, "/v1/device/orders", orderSchema, { method: "POST", body: input }),
  });
}

export function useAddPayment() {
  const token = useToken();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: AddPaymentInput }) =>
      posRequest(token, `/v1/device/orders/${orderId}/payments`, orderSchema, {
        method: "POST",
        body: input,
      }),
    // Le résumé de la session (espèces attendues) change à chaque paiement.
    onSuccess: () => client.invalidateQueries({ queryKey: sessionKey }),
  });
}

export function useCancelOrder() {
  const token = useToken();
  return useMutation({
    mutationFn: ({ orderId, staffMemberId }: { orderId: string; staffMemberId: string }) =>
      posRequest(token, `/v1/device/orders/${orderId}/cancel`, orderSchema, {
        method: "POST",
        body: { staffMemberId, reason: "Vente abandonnée avant paiement" },
      }),
  });
}
