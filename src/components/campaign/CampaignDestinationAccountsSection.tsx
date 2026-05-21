import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { StudioSectionHeader } from '@/components/premium/StudioSectionHeader';
import type { Language } from '@/lib/i18n';
import { useTranslation } from '@/lib/i18n';
import {
  fetchSocialAccounts,
  fetchCampaignPublishingAccounts,
  putCampaignPublishingAccounts,
  type SocialAccount,
} from '@/services/api';
import { Instagram, Linkedin, Loader2, MapPin, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type Props = {
  campaignId: string;
  clientId: string;
  language: Language;
};

function filterByPlatform(accounts: SocialAccount[], platform: string) {
  return accounts.filter((a) => String(a.platform).toLowerCase() === platform);
}

export default function CampaignDestinationAccountsSection({ campaignId, clientId, language }: Props) {
  const t = useTranslation(language);
  const queryClient = useQueryClient();
  const location = useLocation();
  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);

  const { data: socialAccounts = [], isLoading: loadingSocial } = useQuery({
    queryKey: ['social-accounts', 'linked', clientId],
    queryFn: () => fetchSocialAccounts(clientId),
    enabled: !!clientId,
  });

  const { data: publishingAccounts = [], isLoading: loadingPub } = useQuery({
    queryKey: ['campaign-publishing-accounts', campaignId],
    queryFn: () => fetchCampaignPublishingAccounts(campaignId),
    enabled: !!campaignId,
  });

  const linkedinList = useMemo(() => filterByPlatform(socialAccounts, 'linkedin'), [socialAccounts]);
  const instagramList = useMemo(() => filterByPlatform(socialAccounts, 'instagram'), [socialAccounts]);

  const [defaultLinkedin, setDefaultLinkedin] = useState<string | null>(null);
  const [defaultInstagram, setDefaultInstagram] = useState<string | null>(null);

  useEffect(() => {
    const li = publishingAccounts.find((p) => p.platform === 'linkedin' && p.is_default_for_platform);
    const ig = publishingAccounts.find((p) => p.platform === 'instagram' && p.is_default_for_platform);
    setDefaultLinkedin(li?.social_account_id ?? linkedinList[0]?.id ?? null);
    setDefaultInstagram(ig?.social_account_id ?? instagramList[0]?.id ?? null);
  }, [publishingAccounts, linkedinList, instagramList]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const items: {
        social_account_id: string;
        platform: 'linkedin' | 'instagram';
        is_default_for_platform: boolean;
      }[] = [];
      for (const a of linkedinList) {
        items.push({
          social_account_id: a.id,
          platform: 'linkedin',
          is_default_for_platform: a.id === defaultLinkedin,
        });
      }
      for (const a of instagramList) {
        items.push({
          social_account_id: a.id,
          platform: 'instagram',
          is_default_for_platform: a.id === defaultInstagram,
        });
      }
      return putCampaignPublishingAccounts(campaignId, items);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaign-publishing-accounts', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['publication-summary', campaignId] });
      toast.success(t('destinationsSaved'));
    },
    onError: (err: Error) => toast.error(err.message || t('errorGeneric')),
  });

  const loading = loadingSocial || loadingPub;

  return (
    <Card className="overflow-hidden rounded-2xl border-border/50 shadow-studio-sm">
      <CardContent className="p-0">
        <StudioSectionHeader
          icon={<MapPin className="h-5 w-5" strokeWidth={1.75} />}
          title={t('destinationAccounts')}
          description={t('destinationAccountsDesc')}
        />

        <div className="space-y-10 p-6 sm:p-7">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : (
            <>
              <PlatformBlock
                icon={<Linkedin className="h-5 w-5 text-[#0A66C2]" strokeWidth={1.75} />}
                label="LinkedIn"
                defaultSuffix={t('defaultForPlatform')}
                inactiveLabel={t('socialAccountInactive')}
                accounts={linkedinList}
                value={defaultLinkedin}
                onChange={setDefaultLinkedin}
                emptyMessage={t('noSocialAccountsForPlatform').replace('{platform}', 'LinkedIn')}
              />
              <PlatformBlock
                icon={<Instagram className="h-5 w-5 text-pink-600" strokeWidth={1.75} />}
                label="Instagram"
                defaultSuffix={t('defaultForPlatform')}
                inactiveLabel={t('socialAccountInactive')}
                accounts={instagramList}
                value={defaultInstagram}
                onChange={setDefaultInstagram}
                emptyMessage={t('noSocialAccountsForPlatform').replace('{platform}', 'Instagram')}
              />

              {(linkedinList.length > 0 || instagramList.length > 0) && (
                <div className="flex flex-col gap-3 border-t border-border/50 pt-6 sm:flex-row sm:items-center">
                  <Button
                    onClick={() => saveMutation.mutate()}
                    disabled={saveMutation.isPending}
                    size="lg"
                    className="h-11 min-w-[180px] gap-2 shadow-studio-sm"
                  >
                    {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {t('saveDestinations')}
                  </Button>
                  <Button variant="outline" size="lg" className="h-11 gap-2" asChild>
                    <Link
                      to={`/clients/social-accounts?clientId=${encodeURIComponent(clientId)}&returnTo=${returnTo}`}
                    >
                      <ExternalLink className="h-4 w-4" />
                      {t('socialAccountsTitle')}
                    </Link>
                  </Button>
                </div>
              )}

              {linkedinList.length === 0 && instagramList.length === 0 && (
                <Alert className="rounded-2xl border-dashed border-border/70 bg-muted/20">
                  <AlertDescription className="flex flex-col gap-4 text-sm leading-relaxed sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-foreground/90">{t('socialAccountsEmptyDesc')}</span>
                    <Button variant="default" size="sm" className="w-full shrink-0 sm:w-auto" asChild>
                      <Link
                        to={`/clients/social-accounts?clientId=${encodeURIComponent(clientId)}&openConnect=1&returnTo=${returnTo}`}
                      >
                        {t('connectAccount')}
                      </Link>
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function PlatformBlock({
  icon,
  label,
  defaultSuffix,
  inactiveLabel,
  accounts,
  value,
  onChange,
  emptyMessage,
}: {
  icon: React.ReactNode;
  label: string;
  defaultSuffix: string;
  inactiveLabel: string;
  accounts: SocialAccount[];
  value: string | null;
  onChange: (id: string) => void;
  emptyMessage: string;
}) {
  if (accounts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/60 bg-muted/10 px-5 py-5">
        <div className="mb-2 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-card shadow-studio-sm ring-1 ring-border/50">{icon}</span>
          <span className="font-semibold text-foreground">{label}</span>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted/50 ring-1 ring-border/40">{icon}</span>
        <span className="text-base font-semibold text-foreground">{label}</span>
        <span className="text-xs font-medium text-muted-foreground">· {defaultSuffix}</span>
      </div>
      <RadioGroup value={value ?? undefined} onValueChange={onChange} className="grid gap-2.5">
        {accounts.map((a) => (
          <label
            key={a.id}
            className={cn(
              'flex cursor-pointer items-center gap-4 rounded-2xl border border-border/50 bg-card/60 px-4 py-3.5 shadow-studio-sm transition-all',
              'hover:border-primary/25 hover:bg-primary/[0.03]',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring'
            )}
          >
            <RadioGroupItem value={a.id} id={`${label}-${a.id}`} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <Label htmlFor={`${label}-${a.id}`} className="cursor-pointer text-base font-medium leading-tight">
                {a.account_name}
              </Label>
              {!a.is_active && <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">{inactiveLabel}</p>}
            </div>
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}
