import { useQuery } from '@tanstack/react-query';
import MainLayout from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useApp } from '@/contexts/AppContext';
import type { TranslationKey } from '@/lib/i18n';
import { useTranslation } from '@/lib/i18n';
import { API_URL, fetchApiHealth, type ApiHealthConfiguration } from '@/services/api';

/** Stable row order for /api/health.configuration (must match backend snapshot keys). */
const CONFIG_SNAPSHOT_KEYS: (keyof ApiHealthConfiguration)[] = [
  'environment',
  'debug',
  'cors_wildcard',
  'cors_includes_frontend_public_origin',
  'database_configured',
  'app_public_api_url_configured',
  'app_public_api_url_https',
  'frontend_public_url_configured',
  'token_encryption_key_configured',
  'meta_webhook_verify_token_configured',
  'meta_webhook_signature_secret_configured',
  'meta_webhook_endpoint_url',
  'linkedin_oauth_app_configured',
  'linkedin_oauth_redirect_uri_explicit',
  'linkedin_oauth_callback_url',
  'linkedin_oauth_redirect_mismatch_with_app_public',
  'linkedin_api_version',
  'instagram_oauth_app_configured',
  'instagram_oauth_redirect_uri_explicit',
  'instagram_oauth_callback_url',
  'instagram_oauth_redirect_mismatch_with_app_public',
  'instagram_fallback_image_configured',
  'instagram_publish_test_mode',
  'instagram_external_users_guidance',
  'ai_configured',
  'publication_worker_poll_interval_seconds',
  'publication_worker_batch_size',
  'publication_worker_id_set',
  'scheduler_worker_poll_interval_seconds',
];

function formatConfigCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

const Settings = () => {
  const { language } = useApp();
  const t = useTranslation(language);

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
    staleTime: 30 * 1000,
    retry: 1,
  });

  return (
    <MainLayout>
      <div className="p-8 max-w-3xl space-y-8">
        <h1 className="text-3xl font-bold">{t('settings')}</h1>

        <Card>
          <CardHeader>
            <CardTitle>{t('settingsFrontendApiBase')}</CardTitle>
            <CardDescription className="font-mono text-sm break-all">{API_URL}</CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>{t('settingsAppConfigTitle')}</CardTitle>
              <CardDescription className="mt-2">{t('settingsAppConfigDesc')}</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={healthQuery.isFetching}
              onClick={() => healthQuery.refetch()}
            >
              {t('settingsRefreshHealth')}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {healthQuery.isLoading && (
              <p className="text-sm text-muted-foreground">{t('settingsServerHealth')}…</p>
            )}
            {healthQuery.isError && (
              <p className="text-sm text-destructive">{t('settingsHealthLoadFailed')}</p>
            )}
            {healthQuery.data && (
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground mb-3">
                  {t('settingsServerHealth')}:{' '}
                  <span className="font-medium text-foreground">{healthQuery.data.status}</span> ·{' '}
                  {healthQuery.data.service}
                </p>
                {(
                  (healthQuery.data.configuration.environment === 'production' &&
                    !healthQuery.data.configuration.frontend_public_url_configured) ||
                  healthQuery.data.configuration.linkedin_oauth_redirect_mismatch_with_app_public ||
                  healthQuery.data.configuration.instagram_oauth_redirect_mismatch_with_app_public ||
                  (!healthQuery.data.configuration.cors_includes_frontend_public_origin &&
                    healthQuery.data.configuration.frontend_public_url_configured)
                ) && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertTitle>{t('settingsConfigIssuesTitle')}</AlertTitle>
                    <AlertDescription>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                        {healthQuery.data.configuration.environment === 'production' &&
                          !healthQuery.data.configuration.frontend_public_url_configured && (
                            <li>{t('settingsConfigIssueFrontendUrl')}</li>
                          )}
                        {!healthQuery.data.configuration.cors_includes_frontend_public_origin &&
                          healthQuery.data.configuration.frontend_public_url_configured && (
                            <li>{t('settingsConfigIssueCors')}</li>
                          )}
                        {healthQuery.data.configuration.linkedin_oauth_redirect_mismatch_with_app_public && (
                          <li>{t('settingsConfigIssueLiRedirect')}</li>
                        )}
                        {healthQuery.data.configuration.instagram_oauth_redirect_mismatch_with_app_public && (
                          <li>{t('settingsConfigIssueIgRedirect')}</li>
                        )}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}
                <ul className="divide-y rounded-md border">
                  {CONFIG_SNAPSHOT_KEYS.map((key) => {
                    const labelKey = `configSnapshot_${key}` as TranslationKey;
                    const value = healthQuery.data!.configuration[key];
                    return (
                      <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                        <span className="text-muted-foreground">{t(labelKey)}</span>
                        {typeof value === 'boolean' ? (
                          <Badge variant={value ? 'default' : 'secondary'}>
                            {value ? t('settingsBoolYes') : t('settingsBoolNo')}
                          </Badge>
                        ) : (
                          <span
                            className={
                              key === 'instagram_external_users_guidance' && value
                                ? 'max-w-md text-left text-xs leading-snug text-foreground sm:max-w-lg'
                                : 'max-w-[min(100%,18rem)] text-right font-mono text-xs break-all sm:max-w-md'
                            }
                          >
                            {formatConfigCellValue(value)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Settings;
