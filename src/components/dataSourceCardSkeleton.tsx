import { Skeleton } from '@/components/ui/skeleton';

export function DataSourceCardSkeleton() {
  return (
    <div className="w-full rounded-r-none flex flex-col shadow-none p-2 m-0 border border-input overflow-hidden">
      <div className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <div className="self-stretch -my-2 w-8 mr-4 -ml-2 rounded-l-md bg-muted/60 flex items-center justify-center flex-shrink-0" />
          <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
            <div className="flex-grow min-w-0 mr-4">
              <Skeleton className="h-4 w-32 mb-2" />
              <div className="flex gap-2 mb-1">
                <Skeleton className="icon-xs h-3 w-3" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="flex gap-2">
                <Skeleton className="icon-xs h-3 w-3" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
            <div className="self-stretch -my-2 w-2 -mr-2 rounded-none bg-muted/40 flex-shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
}
