"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { addModelToGarage, addVehicleToGarage, chooseGarageVersion, fetchMyGarage, removeModelFromGarage, removeVehicleFromGarage, setDefaultModel, setDefaultVehicle, type GarageVehicle } from "@/lib/api";
import { defaultVehicle as pickDefault } from "@/lib/garage";
import { getAuthToken, useAuth } from "./AuthProvider";

interface GarageValue {
  vehicles: GarageVehicle[];
  /** The car that drives "Shopping for" and "Fits my car" (null when signed out or nothing saved). */
  defaultVehicle: GarageVehicle | null;
  signedIn: boolean;
  loading: boolean;
  /** Saves a car: its year and, when the year has versions, its version (the server asks for it). */
  add: (generationId: string, year: number, versionId?: string) => Promise<void>;
  /** patch-garage-optional-year: saves a car as just its brand and model (no year) */
  addModel: (modelId: string) => Promise<void>;
  /** Removing and choosing the default act on THAT car: two versions of one year are two cars. */
  remove: (v: Pick<GarageVehicle, "generationId" | "year" | "versionId" | "modelId">) => Promise<void>;
  makeDefault: (v: Pick<GarageVehicle, "generationId" | "year" | "versionId" | "modelId">) => Promise<void>;
  /** Gives a car saved before versions existed (a car with no version) its version. */
  chooseVersion: (v: { generationId: string; year: number }, versionId: string) => Promise<void>;
}

const GarageContext = createContext<GarageValue>({ vehicles: [], defaultVehicle: null, signedIn: false, loading: false, add: async () => {}, addModel: async () => {}, remove: async () => {}, makeDefault: async () => {}, chooseVersion: async () => {} });

/** The signed-in buyer's saved cars (the same garage the mobile app shows), loaded once and kept in step with every change made here. */
export function GarageProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // The list belongs to ONE buyer: when somebody else signs in, the old list is simply not theirs (derived below, never reset in an effect).
  const [loaded, setLoaded] = useState<{ userId: string; vehicles: GarageVehicle[] } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const token = getAuthToken();
    if (!token) return;
    let current = true;
    fetchMyGarage(token)
      .then((vehicles) => { if (current) setLoaded({ userId, vehicles }); })
      .catch(() => { if (current) setLoaded({ userId, vehicles: [] }); });
    return () => { current = false; };
  }, [userId]);

  const refresh = useCallback(async () => {
    const token = getAuthToken();
    if (!token || !userId) return;
    setLoaded({ userId, vehicles: await fetchMyGarage(token) });
  }, [userId]);

  const value = useMemo<GarageValue>(() => {
    const vehicles = userId && loaded?.userId === userId ? loaded.vehicles : [];
    const withToken = async (action: (token: string) => Promise<unknown>) => {
      const token = getAuthToken();
      if (!token) throw new Error("Not signed in");
      await action(token);
      await refresh();
    };
    return {
      vehicles,
      defaultVehicle: pickDefault(vehicles),
      signedIn: !!userId,
      loading: !!userId && loaded?.userId !== userId,
      add: (generationId, year, versionId) => withToken((t) => addVehicleToGarage(t, generationId, year, versionId)),
      addModel: (modelId) => withToken((t) => addModelToGarage(t, modelId)),
      // patch-garage-optional-year: a car without a year is found by its model
      remove: (v) => withToken((t) => (v.generationId && v.year ? removeVehicleFromGarage(t, v.generationId, v.year, v.versionId) : removeModelFromGarage(t, v.modelId ?? ""))),
      makeDefault: (v) => withToken((t) => (v.generationId && v.year ? setDefaultVehicle(t, v.generationId, v.year, v.versionId) : setDefaultModel(t, v.modelId ?? ""))),
      chooseVersion: (v, versionId) => withToken((t) => chooseGarageVersion(t, v.generationId, v.year, versionId)),
    };
  }, [userId, loaded, refresh]);

  // patch-best-match: the car of "Shopping for" goes to the website's server in a cookie, so "Best match" brings its parts up (it does not filter)
  const mine = value.defaultVehicle;
  const carCookie = mine ? [mine.generationId ?? "", mine.modelId ?? "", mine.year ?? ""].join("~") : "";
  useEffect(() => {
    if (typeof document === "undefined" || value.loading) return;
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie = carCookie
      ? `leap_my_car=${encodeURIComponent(carCookie)}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax${secure}`
      : `leap_my_car=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }, [carCookie, value.loading]);

  return <GarageContext.Provider value={value}>{children}</GarageContext.Provider>;
}

export const useGarage = (): GarageValue => useContext(GarageContext);
