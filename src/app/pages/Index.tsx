import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "@/components/common/Header";
import SearchSection from "@/components/common/SearchSection";
import AttractionCard from "@/components/common/AttractionCard";
import BottomNavigation from "@/components/common/BottomNavigation";
import APIErrorDisplay from "@/components/common/APIErrorDisplay";
import OptimizedImage from "@/components/common/OptimizedImage";
import SupabaseSetupGuide from "@/components/common/SupabaseSetupGuide";
import { useAttractions } from "@/shared/hooks/useAttractionQueries";
import { MapPin, Star, ArrowRight, Compass, Route, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getThailandPlaceImage } from "@/shared/data/thailandPlaceImages";
import { isDevelopment } from "@/shared/utils/devUtils";
import { splitHomeAttractions } from "@/shared/utils/uniqueAttractions";
import { uniqueAttractionsById } from '@/shared/utils/uniqueAttractions';

const KANCHANABURI_TRIP_URL = "/trips/kanchanaburi-2-days";

interface IndexProps {
  currentLanguage: "th" | "en";
  onLanguageChange: (language: "th" | "en") => void;
}

const Index = ({ currentLanguage, onLanguageChange }: IndexProps) => {
  const navigate = useNavigate();
  const th = currentLanguage === "th";
  const [favorites, setFavorites] = useState<string[]>([]);

  // Try to fetch real data first, fallback to mock data
  const {
    data: apiData,
    error: apiError,
    isLoading: apiLoading,
    refetch: refetchAttractions
  } = useAttractions({
    page: 1,
    limit: 10,
  });

  // Production reads only API records; empty/error responses must never invent places.
  const displayAttractions = uniqueAttractionsById(apiData?.attractions ?? []).map(attraction => ({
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
    // Navigate to our new contextual search results page
    const searchParams = new URLSearchParams();
    searchParams.set('q', query);
    navigate(`/search?${searchParams.toString()}`);
  };

  const handleFavoriteToggle = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((fav) => fav !== id) : [...prev, id]
    );
  };

  const handleCardClick = (id: string) => {
    navigate(`/attraction/${id}`);
  };

  const handleViewMore = () => {
    navigate("/discover");
  };

  // Remove the view switching logic and just render the home page
  return (
    <div className="min-h-screen bg-background pb-20">
      <Header
        currentLanguage={currentLanguage}
        onLanguageChange={onLanguageChange}
      />

      <main id="main-content" role="main" className="focus:outline-none" tabIndex={-1}>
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
              fallbackMessage={currentLanguage === "th" ? "ไม่สามารถโหลดข้อมูลจริงจากเซิร์ฟเวอร์ได้" : "Unable to load live places from the server."}
              currentLanguage={currentLanguage}
            />
          </div>
        )}

        <SearchSection
          currentLanguage={currentLanguage}
          onSearch={handleSearch}
        />

        <nav
          aria-label={th ? "ทางลัดวางแผนเที่ยว" : "Travel planning shortcuts"}
          className="border-b border-border/40 bg-card/30 py-4"
        >
          <div className="container mx-auto grid grid-cols-2 gap-2 px-4 sm:flex sm:flex-wrap sm:items-center lg:pr-20">
            <Button asChild className="min-h-11 px-2 sm:px-4">
              <a href={KANCHANABURI_TRIP_URL} hrefLang="th">
                <Route aria-hidden="true" />
                {th ? "ดูแพลนเที่ยว" : "See trip plans"}
              </a>
            </Button>
            <Button asChild variant="outline" className="min-h-11 px-2 sm:px-4">
              <Link to="/discover?mode=map">
                <MapPin aria-hidden="true" />
                {th ? "เที่ยวใกล้ฉัน" : "Explore nearby"}
              </Link>
            </Button>
            <Button asChild variant="ghost" className="min-h-11 px-2 sm:px-4">
              <Link to="/discover">
                <Compass aria-hidden="true" />
                {th ? "สำรวจทั้งหมด" : "Explore all"}
              </Link>
            </Button>
            <Button asChild variant="ghost" className="min-h-11 px-2 sm:px-4">
              <Link to="/trip-planner">
                <Sparkles aria-hidden="true" />
                {th ? "AI วางแผนเที่ยว" : "AI Trip Planner"}
              </Link>
            </Button>
          </div>
        </nav>

        {/* Enhanced Trending Destinations Section */}
        {(
          <section className="py-8 bg-gradient-to-br from-accent/10 to-accent/5" aria-label={currentLanguage === "th" ? "สถานที่น่าสนใจ" : "Places to explore"}>
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl md:text-3xl font-bold flex items-center">
                  <span className="mr-3 text-2xl" role="img" aria-label="compass">🧭</span>
                  <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                    {currentLanguage === "th" ? "สถานที่น่าสนใจ" : "Places to Explore"}
                  </span>
                </h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6" role="list">
                {featuredAttractions.map((attraction) => (
                  <article
                    key={`trending-${attraction.id}`}
                    className="bg-card/90 backdrop-blur-sm rounded-2xl p-5 border border-border/30 shadow-lg hover:shadow-xl transition-all duration-500 cursor-pointer group hover:scale-[1.02] hover:-translate-y-1"
                    onClick={() => handleCardClick(attraction.id)}
                    role="listitem"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCardClick(attraction.id);
                      }
                    }}
                  >
                    <div className="flex items-center space-x-4">
                      <div className="relative flex-shrink-0">
                        <OptimizedImage
                          src={attraction.image}
                          alt={attraction.name}
                          loading="lazy"
                          className="w-20 h-20 md:w-24 md:h-24 rounded-xl object-cover shadow-md group-hover:scale-110 transition-transform duration-300"
                          width={96}
                          height={96}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-lg md:text-xl truncate group-hover:text-primary transition-colors duration-300">
                          {currentLanguage === "th" && attraction.nameLocal ? attraction.nameLocal : attraction.name}
                        </h3>
                        <p className="text-sm text-muted-foreground flex items-center mt-1">
                          <MapPin className="w-4 h-4 mr-2 text-primary" />
                          {attraction.province}
                        </p>
                        {attraction.reviewCount > 0 && attraction.rating > 0 ? (
                          <div className="flex items-center mt-2 bg-accent/20 px-3 py-1 rounded-full w-fit">
                            <Star className="w-4 h-4 fill-accent-yellow text-accent-yellow mr-2" />
                            <span className="text-sm font-bold">{attraction.rating}</span>
                            <span className="text-xs text-muted-foreground ml-2">
                              ({attraction.reviewCount.toLocaleString()} {currentLanguage === "th" ? "รีวิว" : "reviews"})
                            </span>
                          </div>
                        ) : (
                          <span className="mt-2 block text-xs text-muted-foreground">
                            {currentLanguage === "th" ? "ยังไม่มีคะแนนรีวิวที่ยืนยันได้" : "No verified reviews yet"}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
              ))}
              </div>
            </div>
          </section>
        )}

        {/* Enhanced Attractions Grid */}
        <section className="py-12" aria-label={currentLanguage === "th" ? "สถานที่แนะนำ" : "Recommended places"}>
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl md:text-3xl font-bold mb-2 bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                  {currentLanguage === "th" ? "สถานที่แนะนำ" : "Recommended Places"}
                </h2>
                <p className="text-muted-foreground text-sm md:text-base">
                  {currentLanguage === "th" 
                    ? "สถานที่ท่องเที่ยวยอดนิยมที่คัดสรรมาเป็นพิเศษ"
                    : "Handpicked popular destinations just for you"
                  }
                </p>
              </div>
              <Button 
                variant="outline" 
                onClick={handleViewMore}
                className="flex items-center gap-2 hover:scale-105 transition-transform duration-200 shadow-md hover:shadow-lg"
              >
                <span className="text-sm font-medium">
                  {currentLanguage === "th" ? "ดูทั้งหมด" : "View All"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>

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
                  {th ? "เที่ยวกาญจนบุรี 2 วัน 1 คืน ขับรถเอง" : "Kanchanaburi in 2 days: self-drive itinerary"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {th ? "ดูจุดแวะและเปิดแผนที่นำทางได้เลย" : "Explore the stops and open the driving directions."}
                </p>
              </div>
              <ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
            </a>

            <div 
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6 lg:gap-8"
              role="list"
              aria-label={
                currentLanguage === "th" 
                  ? `รายการสถานที่ท่องเที่ยว ${recommendedAttractions.length} แห่ง`
                  : `Tourist attractions list ${recommendedAttractions.length} places`
              }
            >
              {/* Show only first 8 items on home page */}
              {recommendedAttractions.map((attraction) => (
                <div key={attraction.id} role="listitem" className="h-full">
                  <AttractionCard
                    {...attraction}
                    currentLanguage={currentLanguage}
                    isFavorite={favorites.includes(attraction.id)}
                    onFavoriteToggle={handleFavoriteToggle}
                    onCardClick={handleCardClick}
                  />
                </div>
              ))}
            </div>

            {displayAttractions.length === 0 && (
              <div className="text-center py-16" role="status" aria-live="polite">
                <div className="max-w-md mx-auto">
                  <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-muted to-muted/50 rounded-full flex items-center justify-center">
                    <MapPin className="w-12 h-12 text-muted-foreground" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">
                    {currentLanguage === "th"
                      ? "ไม่พบสถานที่ในหมวดหมู่นี้"
                      : "No places found in this category"}
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    {currentLanguage === "th"
                      ? "ลองเลือกหมวดหมู่อื่น หรือค้นหาสถานที่ที่สนใจ"
                      : "Try selecting another category or search for places you're interested in"}
                  </p>
                  <Button 
                    onClick={handleViewMore}
                    className="shadow-lg hover:shadow-xl transition-shadow duration-300"
                  >
                    {currentLanguage === "th" ? "สำรวจเพิ่มเติม" : "Explore More"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-4xl justify-center gap-5 px-4 py-5 text-xs text-muted-foreground">
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        <Link to="/terms" className="hover:underline">Terms of Use</Link>
      </footer>

      <BottomNavigation currentLanguage={currentLanguage} />
    </div>
  );
};

export default Index;
