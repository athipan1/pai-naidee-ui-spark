import React, { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Search,
  MapPin,
  Waves,
  Landmark,
  Mountain,
  Droplets,
  TreePalm,
  ArrowRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
// PaiNaiDee Admin photo b55e3def-d38c-453f-93c3-720d0fcdd3dc from curated-erawan-falls.
import hero from "@/shared/assets/erawan-hero.webp";
import {
  getRailwayPlaceSuggestions,
  type PlaceSuggestion,
} from "@/services/railway-api.service";

interface SearchSectionProps {
  currentLanguage: "th" | "en";
  onSearch: (query: string) => void;
}

const SearchSection = ({ currentLanguage, onSearch }: SearchSectionProps) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const requestId = useRef(0);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const term = query.trim();
    const id = ++requestId.current;
    setActiveIndex(-1);
    if (term.length < 2 || !showSuggestions) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getRailwayPlaceSuggestions(term, controller.signal)
        .then((items) => {
          if (id === requestId.current) setSuggestions(items);
        })
        .catch(() => {
          if (id === requestId.current) setSuggestions([]);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      requestId.current++;
    };
  }, [query, showSuggestions]);

  const selectSuggestion = (place: PlaceSuggestion) => {
    requestId.current++;
    setQuery(place.nameLocal || place.name);
    setShowSuggestions(false);
    setSuggestions([]);
    navigate(`/attraction/${encodeURIComponent(place.id)}`);
  };

  const handleSearchKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      setShowSuggestions(false);
      setActiveIndex(-1);
    } else if (
      showSuggestions &&
      suggestions.length > 0 &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      event.preventDefault();
      setActiveIndex((current) =>
        event.key === "ArrowDown"
          ? (current + 1) % suggestions.length
          : current <= 0
            ? suggestions.length - 1
            : current - 1
      );
    } else if (
      event.key === "Enter" &&
      showSuggestions &&
      activeIndex >= 0 &&
      suggestions[activeIndex]
    ) {
      event.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    }
  };

  const th = currentLanguage === "th";
  const popup = showSuggestions && suggestions.length > 0;
  const form = useRef<HTMLFormElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!popup) return;
    const viewport = window.visualViewport;
    const update = () => {
      if (!form.current || !list.current) return;
      const box = form.current.getBoundingClientRect();
      const height = viewport?.height ?? window.innerHeight;
      const bottom = (viewport?.offsetTop ?? 0) + height;
      // Account for the footer action, popup padding and the device safe area.
      const navHeight =
        document
          .querySelector(".travel-shell nav.fixed")
          ?.getBoundingClientRect().height ?? 0;
      const reserve = 68 + (bottom >= window.innerHeight - 10 ? navHeight : 0);
      // Bring the input above a software keyboard, leaving room to scroll results.
      if (box.bottom > bottom - reserve - 112 && box.top > 84) {
        window.scrollBy({ top: box.top - 84, behavior: "instant" });
      }
      const available =
        bottom - form.current.getBoundingClientRect().bottom - reserve;
      list.current.style.maxHeight =
        Math.max(96, Math.min(390, available)) + "px";
    };
    update();
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    const close = (event: PointerEvent) => {
      if (!form.current?.contains(event.target as Node))
        setShowSuggestions(false);
    };
    document.addEventListener("pointerdown", close);
    return () => {
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("pointerdown", close);
    };
  }, [popup]);

  useEffect(() => {
    if (activeIndex >= 0 && popup) {
      list.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, popup]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim()) {
      setShowSuggestions(false);
      onSearch(query.trim());
    }
  };
  return (
    <>
      <section className="travel-hero" aria-labelledby="home-title">
        <img
          src={hero}
          alt=""
          decoding="async"
          fetchPriority="high"
          width={1260}
          height={731}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="travel-wrap relative">
          <div className="max-w-[600px]">
            <a
              href="/attraction/curated-erawan-falls"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-white hover:underline"
            >
              <MapPin size={16} aria-hidden />
              {th ? "น้ำตกเอราวัณ · กาญจนบุรี" : "Erawan Falls · Kanchanaburi"}
            </a>
            <h1 data-mascot-avoid id="home-title" className="mb-4 text-white">
              {th ? "วันนี้ ไปไหนดี?" : "Discover Your Dream Destination"}
            </h1>
            <form
              ref={form}
              onSubmit={submit}
              role="search"
              className="travel-search relative z-40"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  setShowSuggestions(false);
              }}
            >
              <Search
                className="ml-2 shrink-0 text-muted-foreground"
                size={20}
                aria-hidden
              />
              <Input
                type="text"
                role="combobox"
                aria-label={
                  th ? "คุณอยากไปเที่ยวที่ไหน?" : "Where do you want to go?"
                }
                className="travel-input"
                placeholder={
                  th ? "ชื่อสถานที่หรือจังหวัด" : "Place or province"
                }
                maxLength={120}
                autoComplete="off"
                enterKeyHint="search"
                value={query}
                aria-expanded={popup}
                aria-autocomplete="list"
                aria-controls={popup ? "place-search-suggestions" : undefined}
                aria-activedescendant={
                  popup && activeIndex >= 0
                    ? "place-suggestion-" + activeIndex
                    : undefined
                }
                onKeyDown={handleSearchKeyDown}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(-1);
                  setSuggestions([]);
                  setShowSuggestions(true);
                }}
              />
              <Button
                type="submit"
                size="icon"
                className="travel-submit"
                aria-label={th ? "ค้นหา" : "Search"}
              >
                <Search />
              </Button>
              {popup && (
                <div className="travel-suggestions">
                  <ul
                    ref={list}
                    role="listbox"
                    id="place-search-suggestions"
                    aria-label={th ? "สถานที่แนะนำ" : "Suggested places"}
                    className="max-h-64 overflow-y-auto overscroll-contain"
                  >
                    {suggestions.map((place, index) => (
                      <li
                        key={place.id}
                        role="option"
                        id={"place-suggestion-" + index}
                        aria-selected={activeIndex === index}
                        className="flex min-h-12 cursor-pointer items-center justify-between gap-2 border-b px-3 py-2 text-sm hover:bg-accent aria-selected:bg-accent aria-selected:text-accent-foreground"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectSuggestion(place)}
                      >
                        <span className="min-w-0 break-words font-medium">
                          {th ? place.nameLocal || place.name : place.name}
                        </span>
                        <span className="max-w-[42%] break-words text-muted-foreground">
                          {place.province}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button
                    className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-semibold text-primary"
                    type="submit"
                  >
                    <span className="truncate">
                      {th ? "ดูผลการค้นหา" : "Search for"} “{query}”
                    </span>
                    <ArrowRight className="shrink-0" size={17} />
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      </section>
      <div
        role="group"
        aria-label={th ? "ค้นหาด่วน" : "Quick search"}
        className="travel-categories travel-wrap"
      >
        {[
          { th: "ทะเล", en: "Beach", icon: Waves },
          { th: "วัด", en: "Temple", icon: Landmark },
          { th: "ภูเขา", en: "Mountain", icon: Mountain },
          { th: "น้ำตก", en: "Waterfall", icon: Droplets },
          { th: "เกาะ", en: "Island", icon: TreePalm },
        ].map(({ icon: Icon, ...item }) => (
          <button key={item.en} onClick={() => onSearch(item[currentLanguage])}>
            <Icon size={22} className="text-primary" aria-hidden />
            {item[currentLanguage]}
          </button>
        ))}
      </div>
    </>
  );
};
export default SearchSection;
