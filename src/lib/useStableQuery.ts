"use client";
import { useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReference, FunctionReturnType, OptionalRestArgs } from "convex/server";

/**
 * useQuery returns `undefined` every time its arguments change (new filter,
 * new search, the date ticking over), which made lists flash: results →
 * skeleton → results. This keeps showing the last result until the new one
 * arrives, and reports `isStale` so the UI can dim it and set aria-busy.
 * The very first load still returns undefined, so skeletons show then.
 */
export function useStableQuery<Q extends FunctionReference<"query">>(
  query: Q,
  ...args: OptionalRestArgs<Q>
): { data: FunctionReturnType<Q> | undefined; isStale: boolean } {
  const fresh = useQuery(query, ...args);
  const [last, setLast] = useState<FunctionReturnType<Q> | undefined>(fresh);
  // Derived state, updated during render (React's documented pattern), so there's no extra flash.
  if (fresh !== undefined && fresh !== last) setLast(fresh);
  return { data: fresh ?? last, isStale: fresh === undefined && last !== undefined };
}
