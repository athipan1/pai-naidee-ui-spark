import { Skeleton } from "@/components/ui/skeleton";

export default function PlaceGridSkeleton({
  language,
  list = false,
}: {
  language: "th" | "en";
  list?: boolean;
}) {
  return (
    <div role="status" aria-busy="true" className="py-4">
      <span className="sr-only">
        {language === "th" ? "กำลังโหลดสถานที่" : "Loading places"}
      </span>
      <div className={list ? "mx-auto grid max-w-2xl gap-5" : "travel-grid"}>
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className={list ? "flex items-center gap-4" : "space-y-3"}
          >
            <Skeleton
              className={
                list
                  ? "aspect-[4/3] w-1/3 rounded-2xl"
                  : "aspect-[4/3] rounded-2xl"
              }
            />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
