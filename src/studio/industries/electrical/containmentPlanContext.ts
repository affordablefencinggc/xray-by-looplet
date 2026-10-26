import { createContext, useContext } from "react";
import type { ContainmentPlanRouteState } from "./containmentRoute.ts";

const EMPTY: ContainmentPlanRouteState = { sheet: 0, unavailableReason: "No active plan sheet is ready for route measurement.", routes: [] };
export const ElectricalContainmentPlanContext = createContext(EMPTY);
export const useElectricalContainmentPlan = () => useContext(ElectricalContainmentPlanContext);
