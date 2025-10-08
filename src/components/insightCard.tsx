import { TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
export function InsigtCard() {
  return (
    <Card className="flex-1 h-full items-stretch border-b justify-center gap-1 px-6 pt-4 pb-3 ">
      <CardHeader>
        <CardDescription>Ganancias</CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
          ₡980,000
        </CardTitle>
        <CardAction>
          <Badge variant="outline">
            <TrendingUp />
            +12.5%
          </Badge>
        </CardAction>
      </CardHeader>
      <CardFooter className="flex-col items-start gap-1.5 text-sm">
        <div className="line-clamp-1 flex gap-2 font-medium">
          Aumento neto <TrendingUp className="size-4" />
        </div>
      </CardFooter>
    </Card>
  );
}
