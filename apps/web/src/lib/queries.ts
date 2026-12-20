"use client";

import {
  type CreateCategoryInput,
  type CreateProductInput,
  type CreateStaffInput,
  categorySchema,
  type Device,
  type DeviceRegistration,
  dailyReportSchema,
  deviceRegistrationSchema,
  deviceSchema,
  menuProductSchema,
  menuSchema,
  myRestaurantSchema,
  type RegisterDeviceInput,
  receiptHeaderSchema,
  staffMemberSchema,
  type UpdateCategoryInput,
  type UpdateProductInput,
  type UpdateRestaurantInput,
  type UpdateStaffInput,
} from "@cx/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "./api.ts";

export const keys = {
  myRestaurants: ["me", "restaurants"] as const,
  devices: (restaurantId: string) => ["restaurants", restaurantId, "devices"] as const,
};

export function useMyRestaurants() {
  return useQuery({
    queryKey: keys.myRestaurants,
    queryFn: () => apiRequest("/v1/me/restaurants", z.array(myRestaurantSchema)),
  });
}

export function useDevices(restaurantId: string) {
  return useQuery({
    queryKey: keys.devices(restaurantId),
    queryFn: () => apiRequest(`/v1/restaurants/${restaurantId}/devices`, z.array(deviceSchema)),
  });
}

export function useRegisterDevice(restaurantId: string) {
  const client = useQueryClient();
  return useMutation<DeviceRegistration, Error, RegisterDeviceInput>({
    mutationFn: (input) =>
      apiRequest(`/v1/restaurants/${restaurantId}/devices`, deviceRegistrationSchema, {
        method: "POST",
        body: input,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.devices(restaurantId) }),
  });
}

export function useRevokeDevice(restaurantId: string) {
  const client = useQueryClient();
  return useMutation<Device, Error, string>({
    mutationFn: (deviceId) =>
      apiRequest(`/v1/restaurants/${restaurantId}/devices/${deviceId}/revoke`, deviceSchema, {
        method: "POST",
        body: {},
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.devices(restaurantId) }),
  });
}

/* ---------- Menu ---------- */

export const menuKey = (restaurantId: string) => ["restaurants", restaurantId, "menu"] as const;

export function useMenu(restaurantId: string) {
  return useQuery({
    queryKey: menuKey(restaurantId),
    queryFn: () => apiRequest(`/v1/restaurants/${restaurantId}/menu`, menuSchema),
  });
}

/** Mutation du menu : la liste est rechargée après chaque changement réussi. */
function useMenuMutation<TInput, TOutput>(
  restaurantId: string,
  request: (base: string, input: TInput) => Promise<TOutput>,
) {
  const client = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn: (input) => request(`/v1/restaurants/${restaurantId}/menu`, input),
    onSuccess: () => client.invalidateQueries({ queryKey: menuKey(restaurantId) }),
  });
}

export const useCreateCategory = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, input: CreateCategoryInput) =>
    apiRequest(`${base}/categories`, categorySchema, { method: "POST", body: input }),
  );

export const useUpdateCategory = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, { id, ...input }: UpdateCategoryInput & { id: string }) =>
    apiRequest(`${base}/categories/${id}`, categorySchema, { method: "PATCH", body: input }),
  );

export const useDeleteCategory = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, id: string) =>
    apiRequest(`${base}/categories/${id}`, z.undefined(), { method: "DELETE" }),
  );

export const useSaveProduct = (restaurantId: string) =>
  useMenuMutation(
    restaurantId,
    (base, { id, input }: { id: string | null; input: CreateProductInput }) =>
      id === null
        ? apiRequest(`${base}/products`, menuProductSchema, { method: "POST", body: input })
        : apiRequest(`${base}/products/${id}`, menuProductSchema, { method: "PATCH", body: input }),
  );

export const useUpdateProduct = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, { id, ...input }: UpdateProductInput & { id: string }) =>
    apiRequest(`${base}/products/${id}`, menuProductSchema, { method: "PATCH", body: input }),
  );

export const useDeleteProduct = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, id: string) =>
    apiRequest(`${base}/products/${id}`, z.undefined(), { method: "DELETE" }),
  );

export const useSetProductPhoto = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, { id, photo }: { id: string; photo: Blob }) =>
    apiRequest(`${base}/products/${id}/photo`, menuProductSchema, { method: "PUT", body: photo }),
  );

export const useRemoveProductPhoto = (restaurantId: string) =>
  useMenuMutation(restaurantId, (base, id: string) =>
    apiRequest(`${base}/products/${id}/photo`, menuProductSchema, { method: "DELETE" }),
  );

/* ---------- Personnel ---------- */

export const staffKey = (restaurantId: string) => ["restaurants", restaurantId, "staff"] as const;

export function useStaff(restaurantId: string) {
  return useQuery({
    queryKey: staffKey(restaurantId),
    queryFn: () => apiRequest(`/v1/restaurants/${restaurantId}/staff`, z.array(staffMemberSchema)),
  });
}

function useStaffMutation<TInput, TOutput>(
  restaurantId: string,
  request: (base: string, input: TInput) => Promise<TOutput>,
) {
  const client = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn: (input) => request(`/v1/restaurants/${restaurantId}/staff`, input),
    onSuccess: () => client.invalidateQueries({ queryKey: staffKey(restaurantId) }),
  });
}

export const useCreateStaff = (restaurantId: string) =>
  useStaffMutation(restaurantId, (base, input: CreateStaffInput) =>
    apiRequest(base, staffMemberSchema, { method: "POST", body: input }),
  );

export const useUpdateStaff = (restaurantId: string) =>
  useStaffMutation(restaurantId, (base, { id, ...input }: UpdateStaffInput & { id: string }) =>
    apiRequest(`${base}/${id}`, staffMemberSchema, { method: "PATCH", body: input }),
  );

export const useResetPin = (restaurantId: string) =>
  useStaffMutation(restaurantId, (base, { id, pin }: { id: string; pin: string }) =>
    apiRequest(`${base}/${id}/pin`, z.undefined(), { method: "POST", body: { pin } }),
  );

export const useDeleteStaff = (restaurantId: string) =>
  useStaffMutation(restaurantId, (base, id: string) =>
    apiRequest(`${base}/${id}`, z.undefined(), { method: "DELETE" }),
  );

/* ---------- Rapports ---------- */

/** Rapport d'une journée ; sans date, la journée en cours du restaurant. */
export function useDailyReport(restaurantId: string, date: string | null) {
  return useQuery({
    queryKey: ["restaurants", restaurantId, "reports", "daily", date] as const,
    queryFn: () =>
      apiRequest(
        `/v1/restaurants/${restaurantId}/reports/daily${date === null ? "" : `?date=${date}`}`,
        dailyReportSchema,
      ),
    placeholderData: (previous) => previous,
  });
}

/* ---------- Réglages du restaurant ---------- */

const settingsKey = (restaurantId: string) => ["restaurants", restaurantId, "settings"] as const;

export function useRestaurantSettings(restaurantId: string) {
  return useQuery({
    queryKey: settingsKey(restaurantId),
    queryFn: () => apiRequest(`/v1/restaurants/${restaurantId}/settings`, receiptHeaderSchema),
  });
}

/** Le nom apparaît aussi dans la navigation : la liste des restaurants est rechargée. */
export function useUpdateRestaurantSettings(restaurantId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateRestaurantInput) =>
      apiRequest(`/v1/restaurants/${restaurantId}/settings`, receiptHeaderSchema, {
        method: "PATCH",
        body: input,
      }),
    onSuccess: (saved) => {
      client.setQueryData(settingsKey(restaurantId), saved);
      return client.invalidateQueries({ queryKey: keys.myRestaurants });
    },
  });
}
