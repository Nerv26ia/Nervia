import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MainLayout from '@/components/layout/MainLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { StudioEmptyState } from '@/components/premium/StudioEmptyState';
import ConnectSocialAccountDialog from '@/components/social/ConnectSocialAccountDialog';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import {
  assignSocialAccountToClient,
  deleteSocialAccount,
  fetchSocialAccounts,
  fetchSocialLinkWorkspace,
  type SocialAccount,
} from '@/services/api';
import {
  Instagram,
  Linkedin,
  Link2,
  Plus,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  isSafeInternalReturnPath,
  readConsumeOauthPostConnectReturn,
} from '@/lib/safeReturnPath';
import { formatLocalDateFromApi, localeTagFromLanguage } from '@/lib/dateTime';

function platformIcon(platform: string) {
  const p = platform.toLowerCase();
  if (p === 'instagram') return <Instagram className="h-5 w-5 text-pink-600" strokeWidth={1.75} />;
  return <Linkedin className="h-5 w-5 text-[#0A66C2]" strokeWidth={1.75} />;
}

function formatConnectedAt(iso: string, language: 'es' | 'en') {
  return formatLocalDateFromApi(iso, localeTagFromLanguage(language), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const ClientSocialAccounts = () => {
  const {
    language,
    selectedClientId,
    setSelectedClientId,
    clients,
    isClientsLoading,
    clientsError,
  } = useApp();
  const t = useTranslation(language);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const returnPath = useMemo(
    () => isSafeInternalReturnPath(searchParams.get('returnTo')),
    [searchParams]
  );
  const [connectOpen, setConnectOpen] = useState(false);
  const [pendingLink, setPendingLink] = useState<SocialAccount | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<SocialAccount | null>(null);
  type OauthBanner =
    | { variant: 'success'; provider?: 'linkedin' | 'instagram' }
    | { variant: 'error'; message?: string; provider?: 'linkedin' | 'instagram' };
  const [oauthBanner, setOauthBanner] = useState<OauthBanner | null>(null);

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null;

  /** Deep link from campaign settings: ?clientId=…&openConnect=1 */
  useEffect(() => {
    const raw = searchParams.get('clientId');
    if (!raw || clients.length === 0) return;
    if (clients.some((c) => c.id === raw)) setSelectedClientId(raw);
  }, [clients, searchParams, setSelectedClientId]);

  useEffect(() => {
    if (searchParams.get('openConnect') !== '1' || !selectedClientId) return;
    setConnectOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('openConnect');
    setSearchParams(next, { replace: true });
  }, [searchParams, selectedClientId, setSearchParams]);

  const {
    data: clientLinkedAccounts = [],
    isLoading: linkedLoading,
    error: linkedError,
    refetch: refetchLinked,
  } = useQuery({
    queryKey: ['social-accounts', 'linked', selectedClientId],
    queryFn: () => fetchSocialAccounts(selectedClientId!),
    enabled: !!selectedClientId,
  });

  const {
    data: linkWorkspaceAccounts = [],
    isLoading: workspaceLoading,
    error: workspaceError,
    refetch: refetchWorkspace,
  } = useQuery({
    queryKey: ['social-accounts', 'link-workspace', selectedClientId],
    queryFn: () => fetchSocialLinkWorkspace(selectedClientId!),
    enabled: !!selectedClientId,
  });

  const isLoading = linkedLoading || workspaceLoading;
  const error = linkedError || workspaceError;
  const refetch = () => {
    void refetchLinked();
    void refetchWorkspace();
  };

  const linkMutation = useMutation({
    mutationFn: (accountId: string) => assignSocialAccountToClient(accountId, selectedClientId!),
    onSuccess: () => {
      void queryClient.refetchQueries({ queryKey: ['social-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-publishing-accounts'] });
      toast.success(t('accountLinkedSuccess'));
      setPendingLink(null);
      if (returnPath) navigate(returnPath, { replace: true });
    },
    onError: (err: Error) => toast.error(err.message || t('error')),
  });

  const deleteMutation = useMutation({
    mutationFn: (accountId: string) => deleteSocialAccount(accountId),
    onSuccess: () => {
      void queryClient.refetchQueries({ queryKey: ['social-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-publishing-accounts'] });
      toast.success(t('accountDeleted'));
      setDeletingAccount(null);
    },
    onError: (err: Error) => toast.error(err.message || t('error')),
  });

  const handleLinkAccount = (acc: SocialAccount) => {
    if (!selectedClientId) return;
    if (acc.client_id && acc.client_id !== selectedClientId) {
      setPendingLink(acc);
      return;
    }
    linkMutation.mutate(acc.id);
  };

  const handleSuccess = () => {
    void queryClient.refetchQueries({ queryKey: ['social-accounts'] });
    queryClient.invalidateQueries({ queryKey: ['campaign-publishing-accounts'] });
    toast.success(language === 'es' ? 'Cuenta conectada' : 'Account connected');
    if (returnPath) navigate(returnPath, { replace: true });
  };

  useEffect(() => {
    const instagram = searchParams.get('instagram_oauth');
    const linkedin = searchParams.get('linkedin_oauth');
    if (!instagram && !linkedin) return;

    const socialCid = searchParams.get('social_client_id');
    if (socialCid && clients.length === 0) {
      return;
    }

    const rawReason = searchParams.get('reason');
    let reasonDecoded = '';
    if (rawReason) {
      try {
        reasonDecoded = decodeURIComponent(rawReason.replace(/\+/g, ' '));
      } catch {
        reasonDecoded = rawReason;
      }
    }

    const provider: 'linkedin' | 'instagram' | undefined = linkedin ? 'linkedin' : instagram ? 'instagram' : undefined;

    if (socialCid && clients.length > 0 && clients.some((c) => c.id === socialCid)) {
      setSelectedClientId(socialCid);
    }

    if (instagram === 'success' || linkedin === 'success') {
      toast.success(language === 'es' ? 'Cuenta conectada con OAuth' : 'OAuth account connected');
      setOauthBanner({ variant: 'success', provider });
      void queryClient.refetchQueries({ queryKey: ['social-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-publishing-accounts'] });
      const oauthClientId = socialCid || searchParams.get('social_client_id');
      const back = readConsumeOauthPostConnectReturn(oauthClientId);
      if (back) {
        const next = new URLSearchParams(searchParams);
        next.delete('instagram_oauth');
        next.delete('linkedin_oauth');
        next.delete('reason');
        next.delete('social_client_id');
        setSearchParams(next, { replace: true });
        navigate(back, { replace: true });
        return;
      }
    } else {
      const msg = reasonDecoded || (language === 'es' ? 'Fallo en OAuth' : 'OAuth failed');
      toast.error(msg);
      setOauthBanner({ variant: 'error', message: msg, provider });
    }

    const next = new URLSearchParams(searchParams);
    next.delete('instagram_oauth');
    next.delete('linkedin_oauth');
    next.delete('reason');
    next.delete('social_client_id');
    setSearchParams(next, { replace: true });
  }, [clients, language, navigate, queryClient, searchParams, setSearchParams, setSelectedClientId]);

  return (
    <MainLayout>
      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8 md:px-8 md:py-10">
        <header className="space-y-4">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary/80">{t('socialAccountsEyebrow')}</p>
              <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">{t('socialAccountsTitle')}</h1>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">{t('socialAccountsSubtitle')}</p>
              {selectedClient && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-medium text-muted-foreground">{t('client')}:</span>
                  <span className="rounded-full bg-primary/[0.08] px-3 py-0.5 text-xs font-semibold text-primary ring-1 ring-primary/15">
                    {selectedClient.name ?? selectedClient.id}
                  </span>
                </div>
              )}
            </div>
            {selectedClientId ? (
              <Button
                onClick={() => setConnectOpen(true)}
                size="lg"
                className="h-11 shrink-0 gap-2 shadow-studio-sm sm:min-w-[200px]"
              >
                <Plus className="h-4 w-4" />
                {t('connectAccount')}
              </Button>
            ) : null}
          </div>
          {returnPath ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-relaxed text-foreground/90">{t('socialReturnHint')}</p>
              <Button asChild variant="default" size="sm" className="h-10 shrink-0 gap-2 shadow-studio-sm sm:min-w-[200px]">
                <Link to={returnPath}>
                  <ArrowLeft className="h-4 w-4" />
                  {t('socialReturnContinueCta')}
                </Link>
              </Button>
            </div>
          ) : null}
        </header>

        {clientsError && (
          <Alert variant="destructive" className="rounded-2xl border-destructive/30">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>{t('error')}</AlertTitle>
            <AlertDescription>{(clientsError as Error).message}</AlertDescription>
          </Alert>
        )}

        {oauthBanner && (
          <Alert
            variant={oauthBanner.variant === 'error' ? 'destructive' : 'default'}
            className={
              oauthBanner.variant === 'success'
                ? 'rounded-2xl border-emerald-500/30 bg-emerald-500/[0.08] text-foreground'
                : 'rounded-2xl border-destructive/30'
            }
          >
            {oauthBanner.variant === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            <AlertTitle>
              {oauthBanner.variant === 'success' ? t('socialOAuthBannerSuccessTitle') : t('socialOAuthBannerErrorTitle')}
              {oauthBanner.provider ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  (
                  {oauthBanner.provider === 'instagram'
                    ? t('socialOAuthProviderInstagram')
                    : t('socialOAuthProviderLinkedIn')}
                  )
                </span>
              ) : null}
            </AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {oauthBanner.variant === 'success'
                  ? t('socialOAuthBannerSuccessDesc')
                  : oauthBanner.message || (language === 'es' ? 'Revisa la configuración OAuth del servidor.' : 'Check server OAuth configuration.')}
              </span>
              <Button type="button" variant="outline" size="sm" className="w-fit shrink-0" onClick={() => setOauthBanner(null)}>
                {t('socialOAuthBannerDismiss')}
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!selectedClientId && !isClientsLoading && (
          <StudioEmptyState
            icon={Sparkles}
            title={t('selectClientForSocial')}
            description={t('socialAccountsSubtitle')}
          />
        )}

        {selectedClientId && (
          <>
            {isLoading && (
              <div className="space-y-4">
                <Skeleton className="h-32 w-full rounded-2xl" />
                <Skeleton className="h-32 w-full rounded-2xl" />
              </div>
            )}

            {error && !isLoading && (
              <Alert variant="destructive" className="rounded-2xl border-destructive/30">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>{t('error')}</AlertTitle>
                <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <span>{(error as Error).message}</span>
                  <Button variant="outline" size="sm" className="w-fit shrink-0" onClick={() => refetch()}>
                    {t('retry')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {!isLoading && !error && linkWorkspaceAccounts.length > 0 && (
              <Card className="overflow-hidden rounded-2xl border-primary/20 bg-primary/[0.03] shadow-studio-sm">
                <CardContent className="space-y-4 p-5 sm:p-6">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-foreground">{t('workspaceSocialAccountsTitle')}</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">{t('workspaceSocialAccountsDesc')}</p>
                  </div>
                  <ul className="space-y-3">
                    {linkWorkspaceAccounts.map((acc) => {
                      const otherClient = acc.client_id
                        ? clients.find((c) => c.id === acc.client_id)
                        : null;
                      const scopeLabel =
                        otherClient?.name ??
                        (acc.client_id ? acc.client_id.slice(0, 8) + '…' : language === 'es' ? 'Sin cliente' : 'Unassigned');
                      return (
                        <li
                          key={acc.id}
                          className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted/50 ring-1 ring-border/50">
                              {platformIcon(String(acc.platform))}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <p className="truncate font-semibold text-foreground">{acc.account_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {String(acc.platform)}
                                {' · '}
                                {language === 'es' ? 'Ámbito: ' : 'Scope: '}
                                <span className="font-medium text-foreground/80">{scopeLabel}</span>
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-10 w-full shrink-0 gap-2 sm:w-auto"
                            disabled={linkMutation.isPending}
                            onClick={() => handleLinkAccount(acc)}
                          >
                            <Link2 className="h-4 w-4" />
                            {t('linkAccountToThisClient')}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            )}

            {!isLoading && !error && clientLinkedAccounts.length === 0 && linkWorkspaceAccounts.length === 0 && (
              <StudioEmptyState
                icon={Linkedin}
                title={t('socialAccountsEmpty')}
                description={t('socialAccountsEmptyDesc')}
                action={
                  <Button size="lg" className="w-full gap-2 shadow-studio-sm sm:w-auto" onClick={() => setConnectOpen(true)}>
                    <Plus className="h-4 w-4" />
                    {t('connectAccount')}
                  </Button>
                }
              />
            )}

            {!isLoading && !error && clientLinkedAccounts.length === 0 && linkWorkspaceAccounts.length > 0 && (
              <div className="rounded-2xl border border-dashed border-border/70 bg-muted/15 px-5 py-6 text-center">
                <p className="text-sm font-medium text-foreground">
                  {language === 'es' ? 'Ninguna cuenta vinculada a este cliente aún' : 'No accounts linked to this client yet'}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {language === 'es'
                    ? 'Usa «Vincular a este cliente» arriba o conecta una cuenta nueva.'
                    : 'Use “Link to this client” above, or connect a new account.'}
                </p>
                <Button size="lg" className="mt-4 gap-2 shadow-studio-sm" onClick={() => setConnectOpen(true)}>
                  <Plus className="h-4 w-4" />
                  {t('connectAccount')}
                </Button>
              </div>
            )}

            {!isLoading && !error && clientLinkedAccounts.length > 0 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border/60 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                  {language === 'es'
                    ? `Cuentas para este cliente: ${clientLinkedAccounts.length}`
                    : `Accounts for this client: ${clientLinkedAccounts.length}`}
                </div>
                <ul className="space-y-4">
                {clientLinkedAccounts.map((acc: SocialAccount) => (
                  <li key={acc.id}>
                    <Card className="overflow-hidden rounded-2xl border-border/50 shadow-studio-sm transition-shadow duration-300 hover:shadow-studio">
                      <CardContent className="p-0">
                        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                          <div className="flex min-w-0 flex-1 items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/50">
                              {platformIcon(String(acc.platform))}
                            </div>
                            <div className="min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-base font-semibold text-foreground">{acc.account_name}</span>
                                <span className="rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  {String(acc.platform)}
                                </span>
                                <span
                                  className={cn(
                                    'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                                    acc.is_active
                                      ? 'border-emerald-500/30 bg-emerald-500/[0.1] text-emerald-800 dark:text-emerald-300'
                                      : 'border-amber-500/35 bg-amber-500/[0.12] text-amber-900 dark:text-amber-200'
                                  )}
                                >
                                  {acc.is_active ? (language === 'es' ? 'Activa' : 'Active') : t('socialAccountInactive')}
                                </span>
                              </div>
                              <p className="font-mono text-[11px] text-muted-foreground">ID · {acc.id.slice(0, 8)}…</p>
                              <p className="text-xs text-muted-foreground">
                                {language === 'es' ? 'Conectada el' : 'Connected'}{' '}
                                <span className="font-medium text-foreground/90">{formatConnectedAt(acc.created_at, language)}</span>
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-9 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setDeletingAccount(acc)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t('deleteSocialAccount')}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      {selectedClientId && (
        <ConnectSocialAccountDialog
          open={connectOpen}
          onOpenChange={setConnectOpen}
          clientId={selectedClientId}
          language={language}
          onSuccess={handleSuccess}
          returnPath={returnPath}
        />
      )}

      <AlertDialog open={!!pendingLink} onOpenChange={(o) => !o && setPendingLink(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('accountMoveConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('accountMoveConfirmDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => pendingLink && linkMutation.mutate(pendingLink.id)}
              disabled={linkMutation.isPending}
            >
              {t('linkAccountToThisClient')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingAccount} onOpenChange={(o) => !o && setDeletingAccount(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteSocialAccountConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingAccount ? (
                <>
                  <span className="font-medium text-foreground">{deletingAccount.account_name}</span>
                  {' — '}
                  {t('deleteSocialAccountWarning')}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingAccount && deleteMutation.mutate(deletingAccount.id)}
              disabled={deleteMutation.isPending}
            >
              {t('deleteSocialAccount')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
};

export default ClientSocialAccounts;
