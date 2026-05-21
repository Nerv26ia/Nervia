import { Link } from 'react-router-dom';
import { Check, ChevronDown, Globe, Loader2, Mail, Moon, Sun } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useTranslation } from '@/lib/i18n';
import { BRAND, gmailComposeTo } from '@/lib/constants';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

function workspaceInitials(name: string | undefined | null): string {
  const s = typeof name === 'string' ? name.trim() : '';
  if (!s) return '?';
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const a = words[0][0];
    const b = words[words.length - 1][0];
    if (a && b) return (a + b).toUpperCase();
  }
  return s.slice(0, 2).toUpperCase();
}

const Header = () => {
  const {
    language,
    setLanguage,
    theme,
    toggleTheme,
    selectedClientId,
    setSelectedClientId,
    logout,
    agency,
    clients,
    isAgencyLoading,
    isClientsLoading,
    agencyError,
    clientsError,
    currentUser,
    isCurrentUserLoading,
    currentUserError,
  } = useApp();

  const t = useTranslation(language);

  // Backend GET /clients returns only current agency's clients (shared app state)
  const availableClients = clients;

  const selectedClient = availableClients.find((c) => c.id === selectedClientId) ?? null;
  const hasClients = availableClients.length > 0;
  const displayLabel = !hasClients
    ? t('noClientSelected')
    : selectedClient
      ? selectedClient.name ?? selectedClient.id
      : t('noClientSelected');

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 bg-card/90 px-6 backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-center gap-6 sm:gap-8">
        <Link
          to="/dashboard"
          className="shrink-0 rounded-md outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Nervia — Dashboard"
        >
          <BrandLogo variant="header" />
        </Link>
        <div className="hidden h-8 w-px shrink-0 bg-border sm:block" aria-hidden />
        {/* Agency display */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground">{t('agency')}:</span>
          <div className="flex items-center gap-2">
            {isAgencyLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
            <span className={agencyError ? 'text-sm font-semibold text-destructive' : 'text-sm font-semibold text-foreground'}>
              {agencyError ? 'Failed to load' : agency?.name || '—'}
            </span>
          </div>
        </div>

        {/* Separator */}
        <div className="h-8 w-px bg-border" />

        {/* Client selector */}
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground">{t('client')}:</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="gap-2 font-semibold text-foreground hover:bg-accent"
                disabled={isClientsLoading || !!clientsError || !hasClients}
              >
                {isClientsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                {clientsError ? 'Clients unavailable' : displayLabel}
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {clientsError ? (
                <div className="px-2 py-1.5 text-sm text-destructive">Failed to load clients</div>
              ) : (
                availableClients.map((client) => (
                  <DropdownMenuItem key={client.id} onClick={() => setSelectedClientId(client.id)}>
                    {client.name ?? client.id}
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
          title={theme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
          className="h-9 w-9 rounded-md border border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
        </Button>

        {/* Language selector: globe + code, dropdown style */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 h-9 min-w-[4.5rem] px-3 rounded-md border border-border bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-colors"
              aria-label={language === 'en' ? 'Language: English' : 'Idioma: Español'}
            >
              <Globe className="w-4 h-4 shrink-0" aria-hidden />
              <span className="text-sm font-medium uppercase tabular-nums">{language}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[9rem]">
            <DropdownMenuItem onClick={() => setLanguage('en')} className="gap-2 cursor-pointer">
              {language === 'en' && <Check className="w-4 h-4 shrink-0 text-primary" />}
              {language !== 'en' && <span className="w-4 shrink-0" />}
              <span className="text-sm font-medium uppercase tabular-nums">EN</span>
              <span className="text-muted-foreground">English</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setLanguage('es')} className="gap-2 cursor-pointer">
              {language === 'es' && <Check className="w-4 h-4 shrink-0 text-primary" />}
              {language !== 'es' && <span className="w-4 shrink-0" />}
              <span className="text-sm font-medium uppercase tabular-nums">ES</span>
              <span className="text-muted-foreground">Español</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 h-10 px-2">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-medium">
                  {isAgencyLoading ? '…' : agencyError ? '!' : workspaceInitials(agency?.name)}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[12rem] max-w-[20rem]">
            <div className="px-2 py-1.5 space-y-0.5">
              {isAgencyLoading && (
                <p className="text-sm font-medium text-muted-foreground">{t('loading')}</p>
              )}
              {!isAgencyLoading && agencyError && (
                <p className="text-sm font-medium text-destructive break-words">{agencyError}</p>
              )}
              {!isAgencyLoading && !agencyError && (
                <>
                  <p className="text-sm font-medium text-foreground truncate" title={agency?.name ?? undefined}>
                    {agency?.name ?? '—'}
                  </p>
                  {isCurrentUserLoading && (
                    <p className="text-xs text-muted-foreground">{t('loading')}</p>
                  )}
                  {!isCurrentUserLoading && currentUserError && (
                    <p className="text-xs text-destructive truncate" title={currentUserError}>
                      {currentUserError}
                    </p>
                  )}
                  {!isCurrentUserLoading && !currentUserError && currentUser?.email && (
                    <p className="text-xs text-muted-foreground truncate">
                      <a
                        href={gmailComposeTo(currentUser.email)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        {currentUser.email}
                      </a>
                    </p>
                  )}
                </>
              )}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onSelect={() => {
                window.open(BRAND.supportGmailComposeUrl, '_blank', 'noopener,noreferrer');
              }}
            >
              <Mail className="w-4 h-4 shrink-0" />
              {t('contactSupport')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={logout}>{t('logout')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export default Header;
