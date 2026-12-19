"use client";

import {
  type CreateCategoryInput,
  type CreateProductInput,
  categorySchema,
  type Device,
  type DeviceRegistration,
  deviceRegistrationSchema,
  deviceSchema,
  menuProductSchema,
  menuSchema,
  myRestaurantSchema,
  type RegisterDeviceInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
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
