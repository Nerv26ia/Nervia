import { LayoutDashboard, Users, FolderKanban, Settings, Mail, Share2, Building2 } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import { BRAND } from '@/lib/constants';
import { BrandLogo } from '@/components/brand/BrandLogo';

const Sidebar = () => {
  const { language, logout, selectedClientId } = useApp();
  const t = useTranslation(language);
  const agencyProfileLabel = language === 'es' ? 'Perfil de agencia' : 'Agency profile';

  const socialAccountsPath = selectedClientId
    ? `/clients/social-accounts?clientId=${encodeURIComponent(selectedClientId)}`
    : '/clients/social-accounts';

  const navItems = [
    { icon: LayoutDashboard, label: t('dashboard'), path: '/dashboard' },
    { icon: Users, label: t('clients'), path: '/clients' },
    { icon: Share2, label: t('socialAccounts'), path: socialAccountsPath },
    { icon: FolderKanban, label: t('campaigns'), path: '/campaigns' },
    { icon: Building2, label: agencyProfileLabel, path: '/agency-profile' },
    { icon: Settings, label: t('settings'), path: '/settings' },
  ];

  return (
    <aside className="flex h-screen w-[17rem] shrink-0 flex-col border-r border-border/60 bg-card/95 shadow-studio-sm backdrop-blur-sm">
      <div className="space-y-3 border-b border-border/50 px-6 py-7">
        <BrandLogo variant="sidebar" />
        <p className="text-[11px] font-semibold uppercase tracking-wider text-primary/70">by REINPIA</p>
      </div>

      <nav className="flex-1 space-y-0.5 p-3">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/clients'}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground transition-all duration-200 hover:bg-muted/80 hover:text-foreground"
            activeClassName="bg-primary/[0.08] font-semibold text-primary shadow-sm ring-1 ring-primary/10 hover:bg-primary/[0.1] hover:text-primary"
          >
            <item.icon className="h-[1.125rem] w-[1.125rem] shrink-0 opacity-90" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-border/50 p-3">
        <a
          href={BRAND.supportGmailComposeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
        >
          <Mail className="h-4 w-4 shrink-0" />
          {t('contactSupport')}
        </a>
        <button
          type="button"
          className="w-full rounded-xl px-3.5 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          onClick={logout}
        >
          {t('logout')}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
