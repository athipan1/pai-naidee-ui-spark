import { lazy, Suspense } from "react";
import { LocateFixed, Search } from "lucide-react";
import Header from "@/components/common/Header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

import {
  useDiscoveryState,
  type DiscoveryMode,
} from "./hooks/useDiscoveryState";
import SearchView from "./SearchView";
const MapView = lazy(() => import("./MapView"));
import BottomNavigation from "@/components/common/BottomNavigation";

interface DiscoverLayoutProps {
  currentLanguage: "th" | "en";
  onLanguageChange: (language: "th" | "en") => void;
}

const DiscoverLayout = ({
  currentLanguage,
  onLanguageChange,
}: DiscoverLayoutProps) => {
  const { state, setMode, setQuery, setSearchFilters } = useDiscoveryState();
  const th = currentLanguage === "th";
  const browsing = state.mode !== "map";

  return (
    <div className="travel-shell">
      <Header
        currentLanguage={currentLanguage}
        onLanguageChange={onLanguageChange}
        discover
      />
      <main id="main-content" tabIndex={-1}>
        <Tabs
          value={browsing ? "search" : "map"}
          // Radix automatic focus activation can fire alongside a pointer press.
          // Only explicit activation should create a navigable history entry.
          activationMode="manual"
          onValueChange={(value) => {
            if (value !== (browsing ? "search" : "map"))
              setMode(value as DiscoveryMode);
          }}
        >
          <div className="travel-wrap mb-4 mt-3">
            <TabsList
              aria-label={th ? "วิธีสำรวจ" : "Discovery mode"}
              className="travel-tabs grid h-auto w-full grid-cols-2 sm:max-w-sm"
            >
              <TabsTrigger
                value="search"
                className="min-h-11 gap-2 rounded-lg px-3 sm:px-6"
              >
                <Search className="h-4 w-4" />
                {th ? "ค้นหา" : "Search"}
              </TabsTrigger>
              <TabsTrigger
                value="map"
                className="min-h-11 gap-2 rounded-lg px-3 sm:px-6"
              >
                <LocateFixed className="h-4 w-4" />
                {th ? "ใกล้ฉัน" : "Nearby"}
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="search" className="mt-0">
            <SearchView
              currentLanguage={currentLanguage}
              onSearch={setQuery}
              query={state.query}
              category={state.category}
              province={state.province}
              onFiltersChange={setSearchFilters}
            />
          </TabsContent>
          <TabsContent value="map" className="mx-auto max-w-[1296px]">
            <Suspense
              fallback={
                <p role="status" className="p-6">
                  {th ? "กำลังโหลดแผนที่…" : "Loading map…"}
                </p>
              }
            >
              <MapView
                key={state.selectedAttractionId}
                onSearch={() => setMode("search")}
                currentLanguage={currentLanguage}
                selectedAttractionId={state.selectedAttractionId}
                filters={{
                  search: state.query || undefined,
                  category: state.category || undefined,
                  province: state.province || undefined,
                }}
              />
            </Suspense>
          </TabsContent>
        </Tabs>
      </main>
      <BottomNavigation currentLanguage={currentLanguage} />
    </div>
  );
};
export default DiscoverLayout;
