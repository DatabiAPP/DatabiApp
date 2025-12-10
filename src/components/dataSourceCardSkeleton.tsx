import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function StatusBar({ left = false }) {
  return left ? (
    <div className="self-stretch -my-2 w-8 mr-4 -ml-2 rounded-l-md bg-gray-200 flex items-center justify-center flex-shrink-0">
      <Skeleton className="h-5 w-5 rounded-full" />
    </div>
  ) : (
    <div className="self-stretch -my-2 w-2 -mr-2 rounded-none bg-gray-100 flex-shrink-0">
      <Skeleton className="h-full w-2 rounded-none" />
    </div>
  );
}

export function DataSourceCardSkeleton() {
  return (
    <Card
      className="w-full rounded-r-none flex flex-col shadow-none p-2 m-0 transition-all duration-[180ms] ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-muted/50 active:scale-[0.99] cursor-pointer overflow-hidden"
      role="article"
      aria-label="Cargando fuente de datos"
    >
      <CardContent className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <StatusBar left />
          <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
            <div className="flex-grow min-w-0 mr-4 flex flex-col gap-y-[2px]">
              <h3 className="font-normal truncate text-sm">
                <Skeleton className="h-4 w-32 rounded-none inline-block p-0 align-baseline -mb-[1px]" />
              </h3>
              <span className="text-detail flex items-center gap-2 mb-1">
                <Skeleton className="icon-xs h-3 w-3 rounded-full inline-block" />
                <Skeleton className="h-3 w-16 rounded-none inline-block align-baseline" />
              </span>
              <span className="text-detail flex items-center gap-2">
                <Skeleton className="icon-xs h-3 w-3 rounded-full inline-block" />
                <Skeleton className="h-3 w-16 rounded-none inline-block align-baseline" />
              </span>
            </div>
            <StatusBar />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
