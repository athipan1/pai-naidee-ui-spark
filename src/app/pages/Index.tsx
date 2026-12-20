import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header, {
  KANCHANABURI_TRIP_URL,
  TravelShortcuts,
} from "@/components/common/Header";
import SearchSection from "@/components/common/SearchSection";
import AttractionCard from "@/components/common/AttractionCard";
import BottomNavigation from "@/components/common/BottomNavigation";
import APIErrorDisplay from "@/components/common/APIErrorDisplay";
import PlaceGridSkeleton from "@/components/common/PlaceGridSkeleton";
import SupabaseSetupGuide from "@/components/common/SupabaseSetupGuide";
import { useAttractions } from "@/shared/hooks/useAttractionQueries";
import { ArrowRight, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getThailandPlaceImage } from "@/shared/data/thailandPlaceImages";
import { isDevelopment } from "@/shared/utils/devUtils";
import {
  splitHomeAttractions,
  uniqueAttractionsById,
} from "@/shared/utils/uniqueAttractions";

interface IndexProps {
  currentLanguage: "th" | "en";
  onLanguageChange: (language: "th" | "en") => void;
}

const Index = ({ currentLanguage, onLanguageChange }: IndexProps) => {
  const navigate = useNavigate();
  const th = currentLanguage === "th";
  const [favorites, setFavorites] = useState<string[]>([]);

  const {
    data: apiData,
    error: apiError,
    isLoading: apiLoading,
    refetch: refetchAttractions,
  } = useAttractions({
    page: 1,
    limit: 10,
  });

  // Production reads only API records; empty/error responses must never invent places.
  const displayAttractions = uniqueAttractionsById(
    apiData?.attractions ?? []
  ).map((attraction) => ({
    id: attraction.id,
    name: attraction.name,
    nameLocal: attraction.nameLocal || attraction.name,
    province: attraction.province,
    provinceEn: attraction.provinceEn,
    category: attraction.category,
    rating: attraction.rating,
    reviewCount: attraction.reviewCount,
    image: getThailandPlaceImage(attraction.name, attraction.image),
    mediaCredits: attraction.mediaCredits,
    description: attraction.description,
    descriptionEn: attraction.descriptionEn,
    tags: attraction.tags,
  }));

  const { featured: featuredAttractions, recommended: recommendedAttractions } =
    splitHomeAttractions(displayAttractions, true);

  const handleSearch = (query: string) => {
    const searchParams = new URLSearchParams();
    searchParams.set("q", query);
    navigate(`/search?${searchParams.toString()}`);
  };

  const handleFavoriteToggle = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((fav) => fav !== id) : [...prev, id]
    );
  };

  const handleCardClick = (id: string) => {
    navigate(`/attraction/${encodeURIComponent(id)}`);
  };

  const handleViewMore = () => {
    navigate("/discover");
  };

  const renderCard = (
    place: (typeof displayAttractions)[number],
    index: number
  ) => (
    <AttractionCard
      key={place.id}
      {...place}
      variant="home"
      priority={index < 2 && featuredAttractions.includes(place)}
      currentLanguage={currentLanguage}
      isFavorite={favorites.includes(place.id)}
      onFavoriteToggle={handleFavoriteToggle}
      onCardClick={handleCardClick}
    />
  );
  // Keep the same ten records in order and never repeat a featured place.
  const lead = [...featuredAttractions, ...recommendedAttractions.slice(0, 2)];
  const more = recommendedAttractions.slice(2);
  return (
    <div className="travel-shell">
      <Header
        currentLanguage={currentLanguage}
        onLanguageChange={onLanguageChange}
      />

      <main
        id="main-content"
        role="main"
        className="focus:outline-none"
        tabIndex={-1}
      >
        {/* Supabase Setup Guide - Only show in development */}
        {isDevelopment && (
          <div className="container mx-auto px-4 pt-4">
            <SupabaseSetupGuide
              currentLanguage={currentLanguage}
              showOnlyIfNeeded={true}
            />
          </div>
        )}

        {/* API Status Display - Only show if needed and in development/when there are issues */}
        {apiError && (
          <div className="container mx-auto px-4 pt-4">
            <APIErrorDisplay
              error={apiError}
              isLoading={apiLoading}
              onRetry={refetchAttractions}
              showRetryButton={!!apiError}
              fallbackMessage={
                currentLanguage === "th"
                  ? "ไม่สามารถโหลดข้อมูลจริงจากเซิร์ฟเวอร์ได้"
                  : "Unable to load live places from the server."
              }
              currentLanguage={currentLanguage}
            />
          </div>
        )}

        <SearchSection
          currentLanguage={currentLanguage}
          onSearch={handleSearch}
        />

        <TravelShortcuts language={currentLanguage} />
        <div className="travel-wrap">
          {apiLoading && <PlaceGridSkeleton language={currentLanguage} />}
          {lead.length > 0 && (
            <section
              aria-labelledby="home-featured"
              className="mt-4 lg:mt-0 lg:border-t lg:pt-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2">
                <h2 id="home-featured" className="travel-heading">
                  {th ? "ที่เที่ยวน่าสนใจ" : "Places to explore"}
                </h2>
                <Button
                  variant="ghost"
                  className="min-h-11 px-1 text-primary"
                  onClick={handleViewMore}
                >
                  {th ? "ดูทั้งหมด" : "View all"} <ArrowRight aria-hidden />
                </Button>
              </div>
              <div className="travel-grid">{lead.map(renderCard)}</div>
            </section>
          )}
          {!apiLoading && !apiError && !lead.length && (
            <div role="status" className="py-10 text-center">
              <h2 className="travel-heading">
                {th ? "ยังไม่มีสถานที่แนะนำ" : "No recommendations yet"}
              </h2>
              <Button className="mt-4 min-h-11" onClick={handleViewMore}>
                {th ? "สำรวจเพิ่มเติม" : "Explore more"}
              </Button>
            </div>
          )}
          <section className="mt-8" aria-labelledby="recommended">
            <h2 id="recommended" className="travel-heading mb-4">
              {th ? "สถานที่แนะนำ" : "Recommended places"}
            </h2>
            <a
              href={KANCHANABURI_TRIP_URL}
              hrefLang="th"
              className="group mb-6 flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3 transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:gap-4 sm:p-5"
            >
              <span className="hidden shrink-0 rounded-xl bg-primary/10 p-3 text-primary sm:inline-flex">
                <Route aria-hidden="true" className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-primary">
                  {th ? "แพลนเที่ยวแนะนำ" : "Featured itinerary · Thai"}
                </p>
                <h3 className="mt-1 text-lg font-bold sm:text-xl">
                  {th
                    ? "เที่ยวกาญจนบุรี 2 วัน 1 คืน ขับรถเอง"
                    : "Kanchanaburi in 2 days: self-drive itinerary"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {th
                    ? "ดูจุดแวะและเปิดแผนที่นำทางได้เลย"
                    : "Explore the stops and open the driving directions."}
                </p>
              </div>
              <ArrowRight
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-primary"
              />
            </a>

            {more.length > 0 && (
              <div className="travel-grid">{more.map(renderCard)}</div>
            )}
          </section>
        </div>
      </main>
      <footer className="travel-wrap mt-12 flex flex-wrap justify-center gap-x-6 border-t py-4 text-sm text-muted-foreground">
        <Link to="/privacy" className="py-3 hover:underline">
          {th ? "ความเป็นส่วนตัว" : "Privacy Policy"}
        </Link>
        <Link to="/terms" className="py-3 hover:underline">
          {th ? "ข้อกำหนดการใช้งาน" : "Terms of Use"}
        </Link>
      </footer>
      <BottomNavigation currentLanguage={currentLanguage} />
    </div>
  );
};
export default Index;
