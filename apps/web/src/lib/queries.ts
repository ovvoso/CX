"use client";

import {
  type Device,
  type DeviceRegistration,
  deviceRegistrationSchema,
  deviceSchema,
  myRestaurantSchema,
  type RegisterDeviceInput,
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
