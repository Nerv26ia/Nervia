import MainLayout from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useApp } from '@/contexts/AppContext';
import { useTranslation, type TranslationKey } from '@/lib/i18n';
import { useQueries, useQuery } from '@tanstack/react-query';
import { fetchCampaigns, fetchPlan, type Campaign, type CampaignStatus } from '@/services/api';

const dashboardStatusKeyMap: Record<CampaignStatus, TranslationKey> = {
  draft: 'draft',
  planning_generated: 'statusPlanningGenerated',
  planning_editing: 'statusPlanningEditing',
  planning_approved: 'statusPlanningApproved',
  posts_generated: 'statusPostsGenerated',
  posts_approved: 'statusPostsApproved',
  scheduled: 'statusScheduled',
  publishing: 'statusPublishing',
  completed: 'statusCompleted',
  cancelled: 'statusCancelled',
};
import { FolderKanban, TrendingUp, Users, Calendar } from 'lucide-react';

const Dashboard = () => {
  const { language, agency, clients, selectedClientId } = useApp();
  const t = useTranslation(language);

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null;

  const {
    data: campaigns = [],
    isLoading: isCampaignsLoading,
    error: campaignsError,
  } = useQuery({
    queryKey: ['dashboard-campaigns', selectedClientId],
    queryFn: () => fetchCampaigns(selectedClientId!),
    enabled: !!selectedClientId,
  });

  const planQueries = useQueries({
    queries: campaigns.map((campaign) => ({
      queryKey: ['dashboard-plan', campaign.id],
      queryFn: () => fetchPlan(campaign.id),
      enabled: !!selectedClientId,
      staleTime: 60_000,
    })),
  });

  const activeCampaigns = campaigns.filter(
    (c: Campaign) => !['completed', 'cancelled', 'canceled'].includes(String(c.status))
  ).length;

  const totalPosts = planQueries.reduce((acc, query) => {
    const plan = query.data;
    if (!plan) return acc;
    if (typeof plan.total_posts === 'number') return acc + plan.total_posts;
    return acc + (Array.isArray(plan.posts) ? plan.posts.length : 0);
  }, 0);
  const totalPostsDisplay = isCampaignsLoading || planQueries.some((q) => q.isLoading) ? '—' : totalPosts;

  // Proxy until social analytics endpoint exists: successful published outcomes over all publish outcomes.
  const publishOutcomes = planQueries.reduce(
    (acc, query) => {
      const posts = query.data?.posts ?? [];
      for (const post of posts) {
        if (post.status === 'published') acc.published += 1;
        if (post.status === 'publish_failed') acc.failed += 1;
      }
      return acc;
    },
    { published: 0, failed: 0 }
  );
  const publishOutcomesTotal = publishOutcomes.published + publishOutcomes.failed;
  const engagementRateDisplay =
    isCampaignsLoading || planQueries.some((q) => q.isLoading)
      ? '—'
      : publishOutcomesTotal === 0
        ? '—'
        : `${((publishOutcomes.published / publishOutcomesTotal) * 100).toFixed(1)}%`;

  const stats = [
    {
      title: t('activeCampaigns'),
      value: activeCampaigns,
      icon: FolderKanban,
      color: 'text-primary',
    },
    {
      title: t('dashboardTotalPosts'),
      value: totalPostsDisplay,
      icon: Calendar,
      color: 'text-success',
    },
    {
      title: t('dashboardEngagementRate'),
      value: engagementRateDisplay,
      icon: TrendingUp,
      color: 'text-accent-foreground',
    },
    {
      title: t('clients'),
      value: clients.length,
      icon: Users,
      color: 'text-muted-foreground',
    },
  ];

  return (
    <MainLayout>
      <div className="p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t('dashboard')}</h1>
          <p className="text-muted-foreground">
            {agency?.name ?? '—'} {selectedClient && ` → ${selectedClient.name ?? selectedClient.id}`}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          {stats.map((stat) => (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stat.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('dashboardRecentActivity')}</CardTitle>
          </CardHeader>
          <CardContent>
            {campaignsError ? (
              <p className="text-sm text-destructive">
                {(campaignsError as Error).message || t('dashboardCampaignsLoadFailed')}
              </p>
            ) : isCampaignsLoading ? (
              <p className="text-sm text-muted-foreground">
                {t('dashboardLoadingCampaigns')}
              </p>
            ) : campaigns.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('dashboardNoCampaignsActivity')}
              </p>
            ) : (
              <div className="space-y-4">
                {campaigns.slice(0, 3).map((campaign) => {
                  const client = clients.find((c) => c.id === campaign.client_id);
                  return (
                    <div
                      key={campaign.id}
                      className="flex items-center justify-between p-4 border rounded-lg"
                    >
                      <div>
                        <p className="font-medium">{campaign.name}</p>
                        <p className="text-sm text-muted-foreground">{client?.name}</p>
                      </div>
                      <span className="text-xs px-3 py-1 rounded-full bg-accent text-accent-foreground capitalize">
                        {t(dashboardStatusKeyMap[campaign.status])}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Dashboard;
