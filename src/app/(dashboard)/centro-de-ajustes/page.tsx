import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  configurationCenterSchema,
  type ConfigurationCenterItem,
} from '@/config/configurationCenterShema';
import { getLocaleTexts } from '@/i18n';
import Link from 'next/link';
import { Cog } from 'lucide-react';

export default function CentroDeAjustesPage() {
  const locale = getLocaleTexts();
  const pageConfig = locale.pages.configurationCenter;
  const cardsConfig = locale.configurationCenter;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2">
      <SeccionTitleGroup title={pageConfig.title} description={pageConfig.description} Icon={Cog} />
      <div className="grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
        {configurationCenterSchema.map((item: ConfigurationCenterItem, i: number) => {
          const config = Object.values(cardsConfig)[i];
          const Icon = item.icon;

          return (
            <Card key={item.key} className="w-full flex flex-col">
              <CardHeader className="items-center flex-1">
                <CardTitle className="text-lg flex items-center gap-4 font-semibold tracking-tight">
                  <div
                    className="flex h-12 w-12 items-center justify-center bg-secondary rounded-full"
                    aria-hidden="true"
                  >
                    <Icon className="h-6 w-6 text-[var(--databi-primary)]" />
                  </div>
                  <span>{config.title}</span>
                </CardTitle>
                <CardDescription className="mt-3 mb-6 text-sm text-muted-foreground">
                  {config.description}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-0 mt-auto">
                {item.disabled ? (
                  <div className="btn-primary w-full btn-disabled flex items-center justify-center">
                    {config.actionLabel}
                  </div>
                ) : (
                  <Button asChild className="btn-primary w-full">
                    <Link href={item.href} aria-label={`${config.actionLabel}: ${config.title}`}>
                      {config.actionLabel}
                    </Link>
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
