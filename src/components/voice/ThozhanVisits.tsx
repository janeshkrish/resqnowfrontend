import { Suspense, useMemo, type ReactNode } from "react";
import { Route, Routes, UNSAFE_LocationContext as LocationContext } from "react-router-dom";
import PageLoading from "@/components/loading/PageLoading";
import { ThozhanVisitContext, useThozhanVisit } from "@/hooks/useThozhanVisit";

/**
 * ResQNow-Thozhan opens over the page the customer was on, and fades off the page they go to next.
 * `children` are the app's pages; `thozhan` is Thozhan's own page.
 */
export default function ThozhanVisits({ thozhan, children }: { thozhan: ReactNode; children: ReactNode }) {
  const { page, visit, from, leaving, opened } = useThozhanVisit();
  const value = useMemo(() => ({ from, leaving, opened }), [from, leaving, opened]);
  return (
    <>
      <LocationContext.Provider value={page}>{children}</LocationContext.Provider>
      {visit ? (
        <ThozhanVisitContext.Provider value={value}>
          <Suspense fallback={from ? null : <PageLoading />}>
            <Routes key={visit.key} location={visit}><Route path="/thozhan" element={thozhan} /></Routes>
          </Suspense>
        </ThozhanVisitContext.Provider>
      ) : null}
    </>
  );
}
