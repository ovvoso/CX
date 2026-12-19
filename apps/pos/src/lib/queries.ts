import { deviceStaffMemberSchema } from "@cx/contracts";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { posRequest } from "./api.ts";
import { useSession } from "./session.ts";

/** Personnel actif de la caisse, avec les PIN hachés (docs/06). */
export function useDeviceStaff() {
  const token = useSession((state) => state.token);
  return useQuery({
    queryKey: ["device", "staff"],
    enabled: token !== null,
    queryFn: () => posRequest(token ?? "", "/v1/device/staff", z.array(deviceStaffMemberSchema)),
  });
}
