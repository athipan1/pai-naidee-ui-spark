import {
  ArrowLeft,
  Compass,
  Globe2,
  LocateFixed,
  MapPin,
  Menu,
  Route,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DarkModeToggle } from "@/components/ui/dark-mode-toggle";
import EnhancedLanguageToggle from "./EnhancedLanguageToggle";
import "@/app/styles/travel.css";

export const KANCHANABURI_TRIP_URL = "/trips/kanchanaburi-2-days";
type Language = "th" | "en";

interface HeaderProps {
  currentLanguage: Language;
  onLanguageChange: (lang: Language) => void;
  discover?: boolean;
}

export function TravelShortcuts({
  language,
  desktop = false,
  discover = false,
}: {
  language: Language;
  desktop?: boolean;
  discover?: boolean;
}) {
  const th = language === "th";
  return (
    <nav
      aria-label={th ? "ทางลัดวางแผนเที่ยว" : "Travel planning shortcuts"}
      className={
        desktop
          ? "travel-links hidden lg:flex"
          : "travel-wrap travel-shortcuts grid grid-cols-2 gap-2 lg:hidden"
      }
    >
      {desktop && (
        <Link aria-current={!discover ? "page" : undefined} to="/">
          {th ? "หน้าแรก" : "Home"}
        </Link>
      )}
      <Link
        className="order-3 lg:order-none"
        aria-current={discover ? "page" : undefined}
        to="/discover"
      >
        {!desktop && <Compass />}
        {th ? (desktop ? "สำรวจ" : "สำรวจทั้งหมด") : "Discover"}
      </Link>
      <Link to="/discover?mode=map">
        {!desktop && <LocateFixed />}
        {th ? "เที่ยวใกล้ฉัน" : "Explore nearby"}
      </Link>
      <a hrefLang="th" href={KANCHANABURI_TRIP_URL}>
        {!desktop && <Route />}
        {th ? "ดูแพลนเที่ยว" : "See trip plans"}
      </a>
      <Link className="order-4 lg:order-none" to="/trip-planner">
        {!desktop && <Sparkles />}
        {th ? "AI วางแผนเที่ยว" : "AI Trip Planner"}
      </Link>
    </nav>
  );
}

export default function Header({
  currentLanguage,
  onLanguageChange,
  discover = false,
}: HeaderProps) {
  const th = currentLanguage === "th";
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const home = th ? "กลับหน้าหลัก" : "Back to home";
  return (
    <header
      data-mascot-avoid
      className="travel-header sticky top-0 z-50 border-b bg-background safe-area-top"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="travel-wrap flex min-h-16 items-center justify-between gap-2 lg:min-h-20">
        {discover ? (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2 h-11 w-11"
              aria-label={home}
              onClick={() => navigate("/")}
            >
              <ArrowLeft />
            </Button>
            <h1 className="text-xl font-bold">{th ? "สำรวจ" : "Discover"}</h1>
          </div>
        ) : (
          <Link
            to="/"
            aria-label={th ? "ไปไหนดี - หน้าแรก" : "PaiNaiDee - Home"}
            className="travel-brand flex items-center gap-2 text-2xl font-bold tracking-tight"
          >
            <span className="grid h-9 w-9 place-items-center rounded-2xl rounded-bl bg-primary text-primary-foreground">
              <MapPin aria-hidden />
            </span>
            {th ? "ไปไหนดี" : "PaiNaiDee"}
          </Link>
        )}
        <TravelShortcuts
          desktop
          language={currentLanguage}
          discover={discover}
        />
        <div className="flex shrink-0 items-center gap-1">
          <div className="relative">
            <Globe2
              size={17}
              className="pointer-events-none absolute left-2 top-1/2 z-10 -translate-y-1/2"
              aria-hidden
            />
            <EnhancedLanguageToggle
              currentLanguage={currentLanguage}
              onLanguageChange={onLanguageChange}
              variant="button"
              showFlag={false}
              className="h-11 border-none pl-8 pr-2 font-semibold"
            />
          </div>
          <DarkModeToggle className="h-11 w-11 px-0" />
          <Link
            to="/profile"
            aria-label={th ? "โปรไฟล์" : "Profile"}
            className="hidden h-11 w-11 items-center justify-center rounded-full border lg:flex"
          >
            <UserRound size={20} />
          </Link>
          <Button
            className="h-11 w-11 lg:hidden"
            size="icon"
            variant="ghost"
            ref={trigger}
            aria-label={
              open
                ? th
                  ? "ปิดเมนู"
                  : "Close menu"
                : th
                  ? "เปิดเมนู"
                  : "Open menu"
            }
            aria-expanded={open}
            aria-controls="travel-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      <nav
        id="travel-menu"
        hidden={!open}
        onClick={() => setOpen(false)}
        aria-label={th ? "เมนูหลัก" : "Main menu"}
        className="absolute inset-x-0 top-full max-h-[70dvh] overflow-y-auto border-b bg-background p-4 shadow-lg lg:hidden"
      >
        <div className="travel-wrap grid [&>a]:flex [&>a]:min-h-11 [&>a]:items-center">
          <Link to="/">{th ? "หน้าแรก" : "Home"}</Link>
          <Link to="/discover">{th ? "สำรวจ" : "Discover"}</Link>
          <Link to="/discover?mode=map">
            {th ? "เที่ยวใกล้ฉัน" : "Explore nearby"}
          </Link>
          <a href={KANCHANABURI_TRIP_URL} hrefLang="th">
            {th ? "ดูแพลนเที่ยว" : "See trip plans"}
          </a>
          <Link to="/trip-planner">
            {th ? "AI วางแผนเที่ยว" : "AI Trip Planner"}
          </Link>
          <Link to="/profile">{th ? "โปรไฟล์" : "Profile"}</Link>
        </div>
      </nav>
    </header>
  );
}
