import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Globe,
  Heart,
  Map,
  MapPin,
  Navigation,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import ImageGallery from "@/components/attraction/ImageGallery";
import GooglePlacePreview from "@/components/attraction/GooglePlacePreview";
import NearbyRealPlaces from "@/components/attraction/NearbyRealPlaces";
import {
  VisitShortcuts,
  visitSections,
} from "@/components/attraction/VisitShortcuts";
import "../styles/travel.css";
import "../styles/place-detail.css";
import BreadcrumbNavigation from "@/components/common/BreadcrumbNavigation";
import { useAttractionDetail } from "@/shared/hooks/useAttractionQueries";
import {
  localizedProvince,
  localizedDescription,
  localizedCategory,
  localizedTag,
} from "@/shared/i18n/placeLocalization";
import {
  reviewedGallery,
  reviewedPhotoCredits,
} from "@/shared/utils/reviewedGallery";
import { STORAGE_KEYS } from "@/shared/utils/constants";
import {
  validPlaceCoordinates,
  placeNavigationUrl,
  readSavedPlaceIds,
} from "@/shared/utils/placeDetail";

interface AttractionDetailProps {
  currentLanguage: "th" | "en";
  onLanguageChange: (language: "th" | "en") => void;
  onBack: () => void;
}

export default function AttractionDetail({
  currentLanguage,
  onLanguageChange,
  onBack,
}: AttractionDetailProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const th = currentLanguage === "th";
  const {
    data: attraction,
    isLoading,
    error,
    refetch,
  } = useAttractionDetail(id);
  const [savedIds, setSavedIds] = useState<string[]>(readSavedPlaceIds);
  const showEmbeddedMap = () => {
    const target = document.getElementById("location");
    target?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
    target?.focus({ preventScroll: true });
  };
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [shareLink, setShareLink] = useState("");

  useEffect(() => {
    setExpanded(false);
    setNotice("");
    setShareLink("");
  }, [id, currentLanguage]);
  useEffect(() => {
    const sync = () => setSavedIds(readSavedPlaceIds());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const saved = !!id && savedIds.includes(id);
  const saveLabel = saved
    ? th
      ? "ยกเลิกบันทึก"
      : "Unsave"
    : th
      ? "บันทึก"
      : "Save";
  const toggleSaved = () => {
    if (!id) return;
    try {
      const latest = readSavedPlaceIds();
      const removing = latest.includes(id);
      const next = removing
        ? latest.filter((value) => value !== id)
        : [...latest, id];
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(next));
      setSavedIds(next);
      setNotice(
        th
          ? removing
            ? "ยกเลิกบันทึกแล้ว"
            : "บันทึกบนอุปกรณ์นี้แล้ว"
          : removing
            ? "Place removed"
            : "Saved on this device"
      );
    } catch {
      setNotice(
        th
          ? "บันทึกไม่ได้ กรุณาตรวจสิทธิ์พื้นที่เก็บข้อมูลของเบราว์เซอร์"
          : "Unable to save. Check browser storage permissions."
      );
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/attraction/${encodeURIComponent(id || "")}`;
    try {
      if (navigator.share)
        await navigator.share({
          title: attraction
            ? th
              ? attraction.nameLocal || attraction.name
              : attraction.name
            : "PaiNaiDee",
          url,
        });
      else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setNotice(th ? "คัดลอกลิงก์แล้ว" : "Link copied");
      } else setShareLink(url);
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === "AbortError"))
        setShareLink(url);
    }
  };

  if (isLoading)
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="travel-shell mx-auto max-w-7xl space-y-6 p-4"
        role="status"
        aria-label={th ? "กำลังโหลดสถานที่" : "Loading destination"}
      >
        <div className="hidden h-40 w-72 rounded-xl bg-muted motion-safe:animate-pulse md:block" />
        <div className="h-[clamp(235px,71vw,395px)] rounded-3xl bg-muted motion-safe:animate-pulse md:h-[clamp(320px,30vw,420px)]" />
        <div className="h-10 w-3/4 rounded-xl bg-muted motion-safe:animate-pulse" />
        <div className="h-40 rounded-3xl bg-muted motion-safe:animate-pulse" />
      </main>
    );
  if (error || !attraction)
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="travel-shell flex min-h-[70vh] items-center justify-center p-6"
      >
        <div className="max-w-md space-y-5 text-center">
          <h1 className="text-2xl font-semibold">
            {th ? "ยังเปิดสถานที่นี้ไม่ได้" : "Destination unavailable"}
          </h1>
          <p className="text-muted-foreground">
            {th
              ? "ไม่พบสถานที่หรือการเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง"
              : "The destination may be unavailable. Please try again."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => navigate("/")}>
              {th ? "กลับหน้าแรก" : "Home"}
            </Button>
            <Button onClick={() => void refetch()}>
              {th ? "ลองใหม่" : "Retry"}
            </Button>
          </div>
        </div>
      </main>
    );

  const name = th ? attraction.nameLocal || attraction.name : attraction.name;
  const province = localizedProvince(attraction, currentLanguage);
  const description = localizedDescription(attraction, currentLanguage);
  const credits = reviewedPhotoCredits(attraction.mediaCredits);
  const approved = reviewedGallery(attraction.images, credits);
  const primary = attraction.image || attraction.images[0];
  // Preserve the published primary; missing rights must never promote a secondary image.
  const images = approved.includes(primary)
    ? [primary, ...approved.filter((url) => url !== primary)]
    : ["/placeholder-attraction.svg", ...approved];
  const hasCoordinates = validPlaceCoordinates(attraction.coordinates);
  const navigationUrl = placeNavigationUrl(attraction);
  const sections = visitSections(description || "");
  const verifiedAccess =
    attraction.navigation && validPlaceCoordinates(attraction.navigation);
  const direction = verifiedAccess
    ? th
      ? "นำทาง"
      : "Directions"
    : th
      ? "ค้นใน Maps"
      : "Find on Maps";
  const DirectionIcon = verifiedAccess ? Navigation : MapPin;
  const navigationLabel = verifiedAccess
    ? th
      ? "นำทางไปจุดเข้าที่ตรวจแล้ว"
      : "Directions to verified access"
    : th
      ? "ค้นสถานที่บน Google Maps"
      : "Find on Google Maps";
  const openNavigation = () =>
    window.open(navigationUrl, "_blank", "noopener,noreferrer");
  const sectionClass =
    "rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8";
  const sourceCredit = credits.find((credit) => credit.url === images[0]);

  return (
    <div className="travel-shell place-page">
      <header className="place-toolbar">
        <Link className="place-brand" to="/">
          <span>
            <MapPin aria-hidden />
          </span>
          {th ? "ไปไหนดี" : "PaiNaiDee"}
        </Link>
        <BreadcrumbNavigation
          currentLanguage={currentLanguage}
          items={[
            { label: th ? "หน้าแรก" : "Home", path: "/" },
            { label: th ? "สำรวจ" : "Explore", path: "/discover" },
            { label: name },
          ]}
        />
        <Button
          variant="ghost"
          onClick={onBack}
          aria-label={th ? "กลับ" : "Back"}
        >
          <ArrowLeft aria-hidden />
          <span className="hidden md:inline">{th ? "กลับ" : "Back"}</span>
        </Button>
        <Button
          variant="ghost"
          aria-label={th ? "แชร์สถานที่" : "Share"}
          onClick={() => void share()}
        >
          <Share2 aria-hidden />
          <span className="hidden lg:inline">{th ? "แชร์" : "Share"}</span>
        </Button>
        <Button
          variant="outline"
          aria-label={th ? "TH · Switch to English" : "EN · Switch to ไทย"}
          onClick={() => onLanguageChange(th ? "en" : "th")}
        >
          {th ? "TH" : "EN"}
        </Button>
        <Button
          variant="ghost"
          aria-label={th ? "รีเฟรชข้อมูลสถานที่" : "Refresh destination"}
          onClick={() => void refetch()}
        >
          <RefreshCw aria-hidden />
        </Button>
      </header>
      <main id="main-content" tabIndex={-1} className="place-main">
        <section
          data-mascot-avoid=""
          aria-labelledby="destination-title"
          className="place-title"
        >
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {[
                ...new Set([
                  attraction.category,
                  ...(attraction.categories || []),
                ]),
              ]
                .filter(Boolean)
                .map((category) => (
                  <Badge
                    key={category}
                    variant="secondary"
                    className="rounded-lg px-2 py-1"
                  >
                    {localizedCategory(category, currentLanguage)}
                  </Badge>
                ))}
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
                {province}
                {attraction.placeFacts?.district
                  ? ` · ${attraction.placeFacts.district}`
                  : ""}
              </span>
            </div>
            <div className="place-name">
              <h1
                id="destination-title"
                className="break-words text-3xl font-bold leading-snug tracking-tight md:text-4xl lg:text-[46px]"
              >
                {name}
              </h1>
              {th && attraction.name && attraction.name !== name && (
                <p
                  lang="en"
                  className="break-words text-base text-muted-foreground sm:text-lg"
                >
                  {attraction.name}
                </p>
              )}
              {attraction.rating > 0 && attraction.reviewCount > 0 && (
                <p className="mt-3 flex items-center gap-2 text-sm">
                  <Star
                    aria-hidden="true"
                    className="h-4 w-4 fill-primary text-primary"
                  />
                  {attraction.rating}{" "}
                  <span className="text-muted-foreground">
                    ({attraction.reviewCount.toLocaleString()}{" "}
                    {th ? "รีวิว" : "reviews"})
                  </span>
                </p>
              )}
            </div>
          </div>
          <div className="hidden gap-2 md:flex">
            <Button
              variant="outline"
              aria-pressed={saved}
              onClick={toggleSaved}
            >
              <Heart aria-hidden className={saved ? "fill-current" : ""} />
              {saveLabel}
            </Button>
            <Button
              variant="outline"
              onClick={openNavigation}
              aria-label={direction + " · " + navigationLabel}
            >
              <DirectionIcon aria-hidden />
              {direction}
            </Button>
          </div>
        </section>
        <ImageGallery
          key={attraction.id}
          images={images}
          alt={name}
          credits={credits}
          language={currentLanguage}
        />
        <div className="place-content">
          <div className="place-shortcuts">
            <VisitShortcuts
              sections={sections}
              th={th}
              expand={() => setExpanded(true)}
            />
            <Button
              variant="outline"
              disabled={!hasCoordinates}
              className="hidden md:inline-flex"
              onClick={showEmbeddedMap}
            >
              <Map aria-hidden />
              {th ? "ดูแผนที่" : "View map"}
            </Button>
          </div>
          <section
            data-mascot-avoid=""
            className="place-plan"
            aria-labelledby="place-plan-title"
          >
            <h2 id="place-plan-title">
              <Sparkles aria-hidden />
              {th ? "ให้ AI ช่วยวางแผนเที่ยว" : "Plan your next trip"}
            </h2>
            <p>
              {th
                ? "เปิดในแท็บใหม่ แล้วเลือกเพิ่มสถานที่นี้เป็นจุดแวะได้"
                : "Opens a new tab where you can request this stop."}
            </p>
            <Button asChild>
              <Link
                to={`/trip-planner?place=${encodeURIComponent(attraction.id)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {th ? "วางแผนเที่ยวด้วย AI" : "Plan a trip with AI"}
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          </section>
          <div className="place-body min-w-0 space-y-6">
            <section aria-labelledby="about-title">
              <h2
                id="about-title"
                className="text-xl font-semibold sm:text-2xl"
              >
                {th ? "เกี่ยวกับสถานที่นี้" : "About this place"}
              </h2>
              <p
                id="place-description"
                data-mascot-avoid=""
                className={`mt-2 whitespace-pre-line text-base leading-7 text-muted-foreground [overflow-wrap:anywhere] ${!expanded && description.length > 280 ? "line-clamp-6" : ""}`}
              >
                {description
                  ? sections.map(({ line, heading }) =>
                      heading ? (
                        <span
                          className="visit-line"
                          tabIndex={-1}
                          id={"visit-" + heading.id}
                          key={heading.id}
                        >
                          {line}
                        </span>
                      ) : (
                        line
                      )
                    )
                  : th
                    ? "ยังไม่มีคำอธิบายสถานที่"
                    : "No description available yet."}
              </p>
              {description.length > 280 && (
                <Button
                  variant="link"
                  className="mt-2 min-h-[44px] px-0"
                  aria-expanded={expanded}
                  aria-controls="place-description"
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded
                    ? th
                      ? "อ่านน้อยลง"
                      : "Read less"
                    : th
                      ? "อ่านเพิ่มเติม"
                      : "Read more"}
                </Button>
              )}
              {attraction.tags.length > 0 && (
                <div className="mt-6 border-t pt-5">
                  <h3 className="mb-3 text-sm font-medium">
                    {th ? "หัวข้อที่เกี่ยวข้อง" : "What you’ll find"}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {attraction.tags.map((tag, i) => (
                      <Badge
                        key={`${tag}-${i}`}
                        variant="outline"
                        className="max-w-full whitespace-normal rounded-full px-3 py-1.5"
                      >
                        {localizedTag(tag, currentLanguage)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {!th && attraction.detailedDescription?.text && (
                <details
                  className="mt-5 border-t pt-4"
                  data-testid="verified-place-details"
                >
                  <summary className="cursor-pointer font-medium">
                    More detail from the encyclopedia
                  </summary>
                  <p className="mt-3 whitespace-pre-line break-words leading-7 text-muted-foreground">
                    {attraction.detailedDescription.text}
                  </p>
                  {attraction.detailedDescription.sourceUrl && (
                    <a
                      className="mt-3 inline-block underline"
                      href={attraction.detailedDescription.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Read original source
                    </a>
                  )}
                </details>
              )}
            </section>
            <section
              id="location"
              tabIndex={-1}
              className={`${sectionClass} scroll-mt-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}
              aria-labelledby="location-title"
            >
              <h2
                id="location-title"
                className="flex items-center gap-2 text-xl font-semibold"
              >
                <MapPin aria-hidden="true" className="h-5 w-5 text-primary" />
                {th ? "แผนที่และการเดินทาง" : "Location & getting there"}
              </h2>
              <p className="mt-3 leading-7 text-muted-foreground">
                {province}
                {attraction.placeFacts?.district
                  ? ` · ${attraction.placeFacts.district}`
                  : ""}
              </p>
              <NearbyRealPlaces
                key={attraction.id}
                place={attraction}
                currentLanguage={currentLanguage}
              />
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                {verifiedAccess
                  ? th
                    ? "ใช้จุดเข้าที่ตรวจสอบแล้วสำหรับการนำทาง"
                    : "Directions use a verified access point."
                  : th
                    ? "ยังไม่ยืนยันจุดทางเข้า กรุณาตรวจเส้นทางกับผู้ดูแลสถานที่"
                    : "Access point is unverified; confirm with the venue."}
              </p>
              <Button
                variant="outline"
                className="mt-4 hidden min-h-[44px] w-full whitespace-normal md:inline-flex"
                onClick={openNavigation}
              >
                <DirectionIcon
                  aria-hidden="true"
                  className="mr-2 h-4 w-4 shrink-0"
                />
                {navigationLabel}
              </Button>
            </section>
            {(sourceCredit || attraction.source?.url) && (
              <details
                className="rounded-2xl border p-5 text-sm text-muted-foreground"
                data-testid="attribution-details"
              >
                <summary className="cursor-pointer font-medium text-foreground">
                  {th ? "เครดิตภาพและแหล่งข้อมูล" : "Photo credits and sources"}
                </summary>
                <div
                  className="mt-3 space-y-3 break-words leading-6"
                  data-testid="photo-attribution"
                >
                  {credits.map((credit) => (
                    <p key={credit.url}>
                      {credit.photographer} ·{" "}
                      {credit.sourcePage ? (
                        <a
                          href={credit.sourcePage}
                          className="underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {th ? "แหล่งภาพ" : "Photo source"}
                        </a>
                      ) : th ? (
                        "ภาพที่ผู้ใช้ส่งให้ PaiNaiDee"
                      ) : (
                        "Submitted by a PaiNaiDee user"
                      )}{" "}
                      ·{" "}
                      {credit.licenseUrl ? (
                        <a
                          href={credit.licenseUrl}
                          className="underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {credit.licenseName}
                        </a>
                      ) : (
                        credit.licenseName
                      )}
                    </p>
                  ))}
                  {attraction.source?.url && (
                    <p>
                      {th ? "แหล่งอ้างอิงสถานที่: " : "Place source: "}
                      <a
                        href={attraction.source.url}
                        className="underline"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {attraction.source.name}
                      </a>
                    </p>
                  )}
                </div>
              </details>
            )}
          </div>
          <aside
            className="place-links min-w-0 space-y-6"
            aria-label={th ? "วางแผนการเข้าชม" : "Plan your visit"}
          >
            {(attraction.externalLinks?.officialWebsite ||
              attraction.externalLinks?.wikipediaUrl) && (
              <nav
                aria-label={th ? "ลิงก์เพิ่มเติม" : "More links"}
                className="space-y-3"
              >
                {attraction.externalLinks?.officialWebsite && (
                  <a
                    href={attraction.externalLinks.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border p-3 text-sm font-medium hover:bg-muted"
                  >
                    <span className="flex items-center gap-2">
                      <Globe aria-hidden="true" className="h-4 w-4" />
                      {th ? "เว็บไซต์ทางการ" : "Official website"}
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                  </a>
                )}
                {attraction.externalLinks?.wikipediaUrl && (
                  <a
                    href={attraction.externalLinks.wikipediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block py-3 text-sm underline"
                  >
                    {th
                      ? "อ่านเพิ่มเติมจากวิกิพีเดีย"
                      : "Read more on Wikipedia"}
                  </a>
                )}
              </nav>
            )}
            <GooglePlacePreview
              key={attraction.id}
              placeId={attraction.id}
              province={attraction.province}
              language={currentLanguage}
            />
          </aside>
        </div>
      </main>
      <div role="status" className="place-notice text-sm text-primary">
        {notice}
      </div>
      <Dialog
        open={!!shareLink}
        onOpenChange={(open) => {
          if (!open) setShareLink("");
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{th ? "แชร์สถานที่" : "Share"}</DialogTitle>
          <label className="block text-sm">
            {th ? "คัดลอกลิงก์เพื่อแชร์" : "Copy this link to share"}
            <input
              readOnly
              value={shareLink}
              onFocus={(event) => event.target.select()}
              className="mt-2 min-h-[44px] w-full rounded-xl border bg-card px-3"
            />
          </label>
        </DialogContent>
      </Dialog>
      <nav
        aria-label={th ? "การทำงานด่วน" : "Quick actions"}
        className="place-dock md:hidden"
      >
        <Button
          variant="outline"
          className="min-h-[48px] gap-2 px-2 text-xs"
          aria-pressed={saved}
          onClick={toggleSaved}
        >
          <Heart
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 ${saved ? "fill-current" : ""}`}
          />
          {saveLabel}
        </Button>
        <Button
          variant="outline"
          className="min-h-[48px] gap-2 px-2 text-xs"
          disabled={!hasCoordinates}
          onClick={showEmbeddedMap}
        >
          <Map aria-hidden="true" className="h-4 w-4 shrink-0" />
          {th ? "แผนที่" : "Map"}
        </Button>
        <Button
          className="min-h-[48px] gap-2 px-2 text-xs"
          aria-label={`${direction} · ${navigationLabel}`}
          onClick={openNavigation}
        >
          <DirectionIcon aria-hidden className="h-4 w-4 shrink-0" />
          {direction}
        </Button>
      </nav>
    </div>
  );
}
