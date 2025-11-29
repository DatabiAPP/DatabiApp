import { SeccionTitleGroup } from '@/components/seccionTitleGroup';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  configurationCenterSchema,
  type ConfigurationCenterItem,
} from '@/config/configurationCenterShema';
import { getLocaleTexts } from '@/i18n';

export default function CentroDeAjustesPage() {
  const locale = getLocaleTexts();
  const pageConfig = locale.pages.configurationCenter;
  const cardsConfig = locale.configurationCenter;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={pageConfig.title} description={pageConfig.description} />
      <div className="grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
        {configurationCenterSchema.map((item: ConfigurationCenterItem, i: number) => {
          const config = Object.values(cardsConfig)[i];
          const Icon = item.icon;

          return (
            <Card key={item.key} className="w-full flex flex-col">
              <CardHeader className="items-center flex-1">
                <CardTitle className="text-lg flex items-center gap-4 font-semibold">
                  <div className="flex h-12 w-12 items-center justify-center bg-zinc-100 rounded-md">
                    <Icon className="h-6 w-6 text-[var(--databi-primary)]" />
                  </div>
                  <span>{config.title}</span>
                </CardTitle>
                <CardDescription className="mt-3 mb-6 text-sm text-zinc-600">
                  {config.description}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-0 mt-auto">
                <Button className="w-full bg-[var(--databi-primary)] text-primary-foreground text-sm font-medium rounded-md hover:bg-[var(--databi-primary)]/75 transition-colors cursor-pointer">
                  {config.actionLabel}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
