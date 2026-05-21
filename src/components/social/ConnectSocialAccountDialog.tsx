import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Loader2, Shield, ChevronDown, Instagram, Linkedin } from 'lucide-react';
import type { Language } from '@/lib/i18n';
import { useTranslation } from '@/lib/i18n';
import {
  createSocialAccount,
  getLinkedInOAuthAuthorizationUrl,
  getInstagramOAuthAuthorizationUrl,
  type SocialPlatform,
} from '@/services/api';
import { cn } from '@/lib/utils';
import { writeOauthPostConnectReturn } from '@/lib/safeReturnPath';

type ConnectSocialAccountDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  language: Language;
  onSuccess: () => void;
  /** In-app path to return to after OAuth (e.g. campaign editor). Paired with clientId for safety. */
  returnPath?: string | null;
};

export default function ConnectSocialAccountDialog({
  open,
  onOpenChange,
  clientId,
  language,
  onSuccess,
  returnPath = null,
}: ConnectSocialAccountDialogProps) {
  const t = useTranslation(language);
  const [platform, setPlatform] = useState<SocialPlatform>('linkedin');
  const [accountName, setAccountName] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [accountId, setAccountId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(true);

  useEffect(() => {
    if (open) {
      setOauthLoading(false);
      setError(null);
    }
  }, [open]);

  const clearError = () => setError(null);

  const reset = () => {
    setPlatform('linkedin');
    setAccountName('');
    setAccessToken('');
    setRefreshToken('');
    setAccountId('');
    setError(null);
    setManualOpen(true);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !accessToken.trim()) {
      setError(language === 'es' ? 'Completa nombre y token de acceso.' : 'Fill in display name and access token.');
      return;
    }
    if (platform === 'instagram' && !accountId.trim()) {
      setError(t('connectAccountInstagramIdRequired'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createSocialAccount({
        client_id: clientId,
        platform,
        account_name: accountName.trim(),
        access_token: accessToken.trim(),
        refresh_token: refreshToken.trim() || undefined,
        account_id: accountId.trim() || undefined,
      });
      onSuccess();
      handleOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleInstagramOAuth = async () => {
    setOauthLoading(true);
    setError(null);
    try {
      if (returnPath) writeOauthPostConnectReturn(returnPath, clientId);
      const url = await getInstagramOAuthAuthorizationUrl(clientId);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
      setOauthLoading(false);
    }
  };

  const handleLinkedInOAuth = async () => {
    setOauthLoading(true);
    setError(null);
    try {
      if (returnPath) writeOauthPostConnectReturn(returnPath, clientId);
      const url = await getLinkedInOAuthAuthorizationUrl(clientId);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
      setOauthLoading(false);
    }
  };

  const linkedInOAuthLabel =
    language === 'es' ? 'Conectar LinkedIn con OAuth' : 'Connect LinkedIn with OAuth';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[min(85vh,680px)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden border-border/60 p-0 shadow-xl sm:max-w-[520px]">
        <div className="shrink-0 border-b border-border/50 bg-gradient-to-br from-primary/[0.07] via-muted/25 to-background px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
          <DialogHeader className="space-y-2 text-left">
            <DialogTitle className="text-xl font-semibold tracking-tight text-foreground">
              {t('connectAccountTitle')}
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
              {t('connectAccountDesc')}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('platform')}</p>
                <Select
                  value={platform}
                  onValueChange={(v) => {
                    clearError();
                    setPlatform(v as SocialPlatform);
                  }}
                >
                  <SelectTrigger id="platform" className="h-11 rounded-xl border-border/60 text-base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="linkedin">LinkedIn</SelectItem>
                    <SelectItem value="instagram">Instagram</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(platform === 'instagram' || platform === 'linkedin') && (
                <section
                  className="rounded-2xl border border-primary/20 bg-primary/[0.06] p-4 shadow-sm ring-1 ring-primary/10"
                  aria-label={t('connectOAuthSectionLabel')}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                      {t('connectOAuthSectionLabel')}
                    </span>
                  </div>
                  <Button
                    type="button"
                    className={cn(
                      'h-12 w-full rounded-xl font-semibold shadow-md transition-all',
                      platform === 'linkedin' &&
                        'bg-[#0A66C2] text-white hover:bg-[#004182] hover:shadow-lg dark:bg-[#0A66C2] dark:hover:bg-[#004182]',
                      platform === 'instagram' &&
                        'bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white hover:opacity-[0.97] hover:shadow-lg'
                    )}
                    onClick={platform === 'instagram' ? handleInstagramOAuth : handleLinkedInOAuth}
                    disabled={oauthLoading || submitting}
                  >
                    {oauthLoading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span className="flex items-center justify-center gap-2">
                        {platform === 'linkedin' ? (
                          <Linkedin className="h-5 w-5 shrink-0" strokeWidth={2} />
                        ) : (
                          <Instagram className="h-5 w-5 shrink-0" strokeWidth={2} />
                        )}
                        {platform === 'instagram' ? t('connectInstagramOAuth') : linkedInOAuthLabel}
                      </span>
                    )}
                  </Button>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    {platform === 'instagram'
                      ? t('connectInstagramOAuthHint')
                      : language === 'es'
                        ? 'Recomendado: el callback seguro guarda tokens cifrados en el servidor.'
                        : 'Recommended: secure redirect stores encrypted tokens on the server.'}
                  </p>
                </section>
              )}

              <div className="relative flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-border/70" />
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('connectOrLabel')}
                </span>
                <div className="h-px flex-1 bg-border/70" />
              </div>

              <Collapsible open={manualOpen} onOpenChange={setManualOpen}>
                <div className="rounded-2xl border border-border/60 bg-muted/20">
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">{t('connectManualSectionLabel')}</p>
                        <p className="text-xs text-muted-foreground">{t('connectManualSectionHint')}</p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary">
                        <span className="hidden sm:inline">
                          {manualOpen ? t('connectToggleManualCollapse') : t('connectToggleManualExpand')}
                        </span>
                        <ChevronDown
                          className={cn('h-4 w-4 transition-transform duration-200', manualOpen && 'rotate-180')}
                          aria-hidden
                        />
                      </span>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="data-[state=closed]:animate-out data-[state=closed]:fade-out-0">
                    <div className="space-y-5 border-t border-border/50 px-4 pb-4 pt-2">
                      <div className="space-y-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {t('connectFormProfileSection')}
                        </p>
                        <div className="space-y-2">
                          <Label htmlFor="accountName" className="text-sm font-medium">
                            {t('accountDisplayName')}
                          </Label>
                          <Input
                            id="accountName"
                            value={accountName}
                            onChange={(e) => {
                              setAccountName(e.target.value);
                              clearError();
                            }}
                            placeholder="Acme Corp"
                            className="h-11 rounded-xl border-border/60"
                            autoComplete="off"
                          />
                        </div>
                      </div>

                      <div className="space-y-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {t('connectFormCredentialsSection')}
                        </p>
                        <div className="space-y-2">
                          <Label htmlFor="accessToken" className="text-sm font-medium">
                            {t('accessToken')}
                          </Label>
                          <Textarea
                            id="accessToken"
                            value={accessToken}
                            onChange={(e) => {
                              setAccessToken(e.target.value);
                              clearError();
                            }}
                            placeholder="••••••••"
                            className="min-h-[80px] resize-y rounded-xl border-border/60 font-mono text-sm leading-relaxed"
                            autoComplete="off"
                            spellCheck={false}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="refreshToken" className="text-sm font-medium">
                            {t('refreshTokenOptional')}
                          </Label>
                          <Textarea
                            id="refreshToken"
                            value={refreshToken}
                            onChange={(e) => {
                              setRefreshToken(e.target.value);
                              clearError();
                            }}
                            className="min-h-[56px] resize-y rounded-xl border-border/60 font-mono text-sm"
                            autoComplete="off"
                            spellCheck={false}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="extId" className="text-sm font-medium">
                            {platform === 'instagram'
                              ? t('connectAccountInstagramExternalIdLabel')
                              : t('connectAccountLinkedInExternalIdLabel')}
                          </Label>
                          <Input
                            id="extId"
                            value={accountId}
                            onChange={(e) => {
                              setAccountId(e.target.value);
                              clearError();
                            }}
                            placeholder={
                              platform === 'instagram' ? '17841400000000000' : '123456789 or urn:li:organization:…'
                            }
                            className="h-11 rounded-xl border-border/60 font-mono text-sm"
                            autoComplete="off"
                          />
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {platform === 'linkedin'
                              ? t('connectAccountExternalIdHintLinkedIn')
                              : t('connectAccountExternalIdHintInstagram')}
                          </p>
                        </div>
                      </div>

                      <Alert className="rounded-xl border-primary/20 bg-primary/[0.04] text-foreground">
                        <Shield className="h-4 w-4 shrink-0 text-primary" />
                        <AlertDescription className="text-xs leading-relaxed sm:text-sm">
                          {t('connectAccountTokensEncryptedNote')}
                        </AlertDescription>
                      </Alert>
                    </div>
                  </CollapsibleContent>
                </div>
              </Collapsible>
            </div>
          </div>

          <div className="shrink-0 space-y-3 border-t border-border/60 bg-background/95 px-5 py-4 backdrop-blur-sm sm:px-6">
            {error && (
              <Alert variant="destructive" className="rounded-xl" role="alert">
                <AlertTitle className="text-sm">{t('socialOAuthBannerErrorTitle')}</AlertTitle>
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl sm:w-auto"
                onClick={() => handleOpenChange(false)}
                disabled={submitting}
              >
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                disabled={submitting || oauthLoading}
                className="h-11 w-full min-w-[140px] rounded-xl shadow-studio-sm sm:w-auto"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('save')}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
