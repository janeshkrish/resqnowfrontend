import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { NewVehicle } from "@/components/garage/AddVehicleFlow";
import { useAuth } from "@/contexts/AuthContext";
import { GARAGE_QUERY_KEY, addVehicle, helpPath, listVehicles, removeVehicle, setVehicleStatus, shortMake, type Vehicle, type VehicleStatus } from "@/lib/garage";
import { MY_REQUESTS_KEY, fetchMyRequests } from "@/lib/myRequests";

const byNewest = (list: Vehicle[]) =>
  [...list].sort((a, b) => (Date.parse(b.created_at ?? "") || b.id) - (Date.parse(a.created_at ?? "") || a.id));

type Options = { startAdding?: boolean; onAddClosed?: () => void; /** After a new vehicle is saved. */ onAdded?: () => void };

/** The saved vehicles: listing, adding, changing the status, removing and asking for help. Shared by the phone page and the desktop page. */
export function useMyGarage({ startAdding = false, onAddClosed, onAdded }: Options = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(startAdding);
  const [sheetId, setSheetId] = useState<number | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Vehicle | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => { if (startAdding) setAdding(true); }, [startAdding]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const showToast = (message: string) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };

  const vehiclesQuery = useQuery({
    queryKey: GARAGE_QUERY_KEY,
    queryFn: listVehicles,
    enabled: Boolean(user?.id),
  });
  const vehicles = byNewest(vehiclesQuery.data ?? []);
  const sheetVehicle = vehicles.find((v) => v.id === sheetId) ?? null;

  // Past requests, for "Helped" and "Last help". The garage works without them.
  const requestsQuery = useQuery({
    queryKey: MY_REQUESTS_KEY,
    queryFn: ({ signal }) => fetchMyRequests(signal),
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  });

  const closeAdd = () => {
    setAdding(false);
    onAddClosed?.();
  };

  const add = useMutation({
    mutationFn: (input: NewVehicle) => addVehicle(input),
    onSuccess: async (_result, input) => {
      await queryClient.invalidateQueries({ queryKey: GARAGE_QUERY_KEY });
      onAdded?.();
      closeAdd();
      showToast(`${shortMake(input.make)} ${input.model} saved to your garage`);
    },
  });

  const remove = useMutation({
    mutationFn: (vehicle: Vehicle) => removeVehicle(vehicle.id),
    onSuccess: async (_result, vehicle) => {
      setRemoveTarget(null);
      setSheetId(null);
      await queryClient.invalidateQueries({ queryKey: GARAGE_QUERY_KEY });
      showToast(`${shortMake(vehicle.make)} ${vehicle.model} removed`);
    },
    onError: () => showToast("The vehicle wasn’t removed. Try again."),
  });

  const status = useMutation({
    mutationFn: ({ vehicle, value }: { vehicle: Vehicle; value: VehicleStatus }) => setVehicleStatus(vehicle.id, value),
    // Show the new status straight away; put it back if the save fails.
    onMutate: async ({ vehicle, value }) => {
      await queryClient.cancelQueries({ queryKey: GARAGE_QUERY_KEY });
      const previous = queryClient.getQueryData<Vehicle[]>(GARAGE_QUERY_KEY);
      queryClient.setQueryData<Vehicle[]>(GARAGE_QUERY_KEY, (list) => (list ?? []).map((v) => (v.id === vehicle.id ? { ...v, status: value } : v)));
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(GARAGE_QUERY_KEY, context.previous);
      showToast("The status wasn’t changed. Try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: GARAGE_QUERY_KEY }),
  });

  const getHelp = (vehicle: Vehicle) => {
    setSheetId(null);
    navigate(helpPath(vehicle));
  };

  const startAdd = () => {
    add.reset();
    setSheetId(null);
    setAdding(true);
  };

  return { vehiclesQuery, vehicles, requestsQuery, adding, startAdd, closeAdd, add, remove, status, toast, setSheetId, sheetVehicle, removeTarget, setRemoveTarget, getHelp };
}
