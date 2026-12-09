import { SkeletonBlock } from "@/components/ui/StateViews";

export default function AppRouteLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman..."
      className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4"
    >
      <SkeletonBlock className="h-5 w-44" />
      <SkeletonBlock className="h-28 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <SkeletonBlock className="h-40 w-full rounded-xl" />
        <SkeletonBlock className="h-40 w-full rounded-xl" />
        <SkeletonBlock className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
