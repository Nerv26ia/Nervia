import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useApp } from '@/contexts/AppContext';
import { useTranslation } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { registerOwner } from '@/services/auth';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Loader2 } from 'lucide-react';

/** Common DNS suffixes stripped when pasting a hostname/domain into the slug field (matches backend uniqueness intent). */
const TENANT_SLUG_TLD_SUFFIXES = new Set([
  'com', 'net', 'org', 'io', 'co', 'ai', 'app', 'dev', 'info', 'biz',
  'us', 'uk', 'es', 'mx', 'gov', 'edu', 'ca', 'de', 'fr', 'br',
]);

/**
 * Turns pasted URLs/domains into a backend-safe slug (`^[a-z0-9-]+$`).
 * Examples: `www.sprintpilotbsc.com` → `sprintpilotbsc`, `Acme Marketing` → `acme-marketing`.
 */
function normalizeTenantSlug(input: string): string {
  const s = input.trim().toLowerCase();
  if (!s) return '';

  let candidate = s;

  const looksLikeHost =
    s.includes('://') ||
    s.startsWith('www.') ||
    /\.[a-z]{2,}(\/|$|[\s?#])/i.test(s);

  if (looksLikeHost) {
    try {
      const originPart = s.includes('://') ? s : `https://${s.split(/[/\s?#]/)[0]}`;
      candidate = new URL(originPart).hostname.replace(/^www\./, '');
    } catch {
      candidate = s.replace(/^www\./, '').split(/[/\s?#]/)[0];
    }
  }

  const parts = candidate.split('.').filter((p) => p.length > 0);
  let labels = [...parts];
  while (labels.length > 1 && TENANT_SLUG_TLD_SUFFIXES.has(labels[labels.length - 1])) {
    labels.pop();
  }

  let slug = labels.join('-');
  slug = slug.replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');

  if (slug.length > 100) {
    slug = slug.slice(0, 100).replace(/-+$/g, '');
  }
  return slug;
}

const registerSchema = z
  .object({
    full_name: z.string().trim().min(1, { message: 'Name is required' }).max(255),
    email: z.string().trim().email({ message: 'Please enter a valid email address' }).max(255),
    tenant_name: z.string().trim().min(1, { message: 'Organization name is required' }).max(255),
    tenant_slug: z
      .string()
      .transform((val) => normalizeTenantSlug(val))
      .pipe(
        z
          .string()
          .min(1, { message: 'URL slug is required' })
          .max(100)
          .regex(/^[a-z0-9-]+$/, {
            message: 'Use lowercase letters, numbers, and hyphens only',
          })
      ),
    password: z
      .string()
      .min(8, { message: 'Password must be at least 8 characters long' })
      .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
      .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
      .regex(/\d/, { message: 'Password must contain at least one digit' }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const Register = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setIsAuthenticated, language } = useApp();
  const t = useTranslation(language);
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      tenant_name: '',
      tenant_slug: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterFormValues) => {
    try {
      setIsLoading(true);
      const response = await registerOwner({
        email: data.email,
        full_name: data.full_name,
        password: data.password,
        tenant_name: data.tenant_name,
        tenant_slug: data.tenant_slug,
      });

      const { access_token, refresh_token } = response.tokens;
      const token = access_token;

      localStorage.setItem('access_token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(response.user));

      queryClient.clear();
      setIsAuthenticated(true);
      toast({
        title: language === 'es' ? 'Cuenta creada' : 'Account created',
        description: language === 'es' ? 'Bienvenido a NERVIA' : 'Welcome to NERVIA',
      });
      navigate('/dashboard');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Registration failed';
      toast({
        variant: 'destructive',
        title: language === 'es' ? 'Error' : 'Error',
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/20 p-4">
      <Card className="w-full max-w-md shadow-xl border-border/50">
        <CardHeader className="space-y-3 text-center pb-6">
          <div className="mb-1 flex justify-center px-2">
            <BrandLogo variant="auth" />
          </div>
          <CardTitle className="text-2xl font-semibold">{t('registerTitle')}</CardTitle>
          <CardDescription className="text-base">{t('registerSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="full_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fullName')}</FormLabel>
                    <FormControl>
                      <Input type="text" autoComplete="name" placeholder="Jane Doe" {...field} className="h-11" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('email')}</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="name@company.com"
                        {...field}
                        className="h-11"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tenant_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('organizationName')}</FormLabel>
                    <FormControl>
                      <Input type="text" placeholder="Acme Marketing" {...field} className="h-11" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tenant_slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('organizationSlug')}</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="off"
                        placeholder="acme-marketing"
                        {...field}
                        className="h-11"
                        onBlur={(e) => {
                          field.onBlur();
                          const normalized = normalizeTenantSlug(e.target.value);
                          if (normalized !== field.value) {
                            field.onChange(normalized);
                          }
                        }}
                      />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">{t('organizationSlugHint')}</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('password')}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" placeholder="••••••••" {...field} className="h-11" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('confirmPassword')}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" placeholder="••••••••" {...field} className="h-11" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full h-11 text-base font-medium" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('createAccount')}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                {t('alreadyHaveAccount')}{' '}
                <Link to="/login" className="text-primary font-medium hover:underline">
                  {t('signIn')}
                </Link>
              </p>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Register;
