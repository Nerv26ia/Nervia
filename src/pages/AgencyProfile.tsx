import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import MainLayout from '@/components/layout/MainLayout';
import { useApp } from '@/contexts/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { changePassword, updateMyAgency } from '@/services/api';
import { Loader2 } from 'lucide-react';

const SLUG_REGEX = /^[a-z0-9-]+$/;

const AgencyProfile = () => {
  const { agency, language } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    setName(agency?.name ?? '');
    setSlug(agency?.slug ?? '');
  }, [agency?.name, agency?.slug]);

  const labels = useMemo(
    () =>
      language === 'es'
        ? {
            title: 'Perfil de la agencia',
            subtitle: 'Muestra y actualiza la información de tu agencia.',
            profileCard: 'Información de la agencia',
            profileDesc: 'Estos datos representan a tu agencia en el proyecto.',
            agencyId: 'ID de la agencia',
            agencyName: 'Nombre de la agencia',
            agencySlug: 'Slug',
            slugHelp: 'Usa minúsculas, números y guiones (ej. mi-agencia).',
            save: 'Guardar cambios',
            saving: 'Guardando…',
            successTitle: 'Perfil actualizado',
            successDesc: 'La información de la agencia se actualizó correctamente.',
            missingName: 'El nombre de la agencia es obligatorio.',
            invalidSlug: 'El slug solo puede tener minúsculas, números y guiones.',
            securityCard: 'Seguridad',
            securityDesc: 'Actualiza la contraseña de acceso de tu cuenta.',
            currentPassword: 'Contraseña actual',
            newPassword: 'Nueva contraseña',
            confirmPassword: 'Confirmar nueva contraseña',
            updatePassword: 'Actualizar contraseña',
            updatingPassword: 'Actualizando…',
            passwordUpdatedTitle: 'Contraseña actualizada',
            passwordUpdatedDesc: 'Tu contraseña se actualizó correctamente.',
            passwordMismatch: 'La nueva contraseña y la confirmación no coinciden.',
            passwordRequired: 'Debes completar los campos de contraseña.',
          }
        : {
            title: 'Agency profile',
            subtitle: 'Display and update your agency information.',
            profileCard: 'Agency details',
            profileDesc: 'These values represent your agency across the project.',
            agencyId: 'Agency ID',
            agencyName: 'Agency name',
            agencySlug: 'Slug',
            slugHelp: 'Use lowercase letters, numbers, and dashes (e.g. my-agency).',
            save: 'Save changes',
            saving: 'Saving…',
            successTitle: 'Profile updated',
            successDesc: 'Agency information was updated successfully.',
            missingName: 'Agency name is required.',
            invalidSlug: 'Slug can only contain lowercase letters, numbers, and dashes.',
            securityCard: 'Security',
            securityDesc: 'Update your account access password.',
            currentPassword: 'Current password',
            newPassword: 'New password',
            confirmPassword: 'Confirm new password',
            updatePassword: 'Update password',
            updatingPassword: 'Updating…',
            passwordUpdatedTitle: 'Password updated',
            passwordUpdatedDesc: 'Your password was updated successfully.',
            passwordMismatch: 'New password and confirmation do not match.',
            passwordRequired: 'All password fields are required.',
          },
    [language]
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      const trimmedSlug = slug.trim().toLowerCase();
      if (!trimmedName) throw new Error(labels.missingName);
      if (trimmedSlug && !SLUG_REGEX.test(trimmedSlug)) throw new Error(labels.invalidSlug);
      return updateMyAgency({
        name: trimmedName,
        slug: trimmedSlug || null,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['agency', 'me'] });
      setError(null);
      toast({
        title: labels.successTitle,
        description: labels.successDesc,
      });
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : 'Request failed');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword || !newPassword || !confirmPassword) {
        throw new Error(labels.passwordRequired);
      }
      if (newPassword !== confirmPassword) {
        throw new Error(labels.passwordMismatch);
      }
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
    },
    onSuccess: () => {
      setPasswordError(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: labels.passwordUpdatedTitle,
        description: labels.passwordUpdatedDesc,
      });
    },
    onError: (err: unknown) => {
      setPasswordError(err instanceof Error ? err.message : 'Request failed');
    },
  });

  return (
    <MainLayout>
      <div className="max-w-3xl space-y-6 p-8">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">{labels.title}</h1>
          <p className="text-sm text-muted-foreground">{labels.subtitle}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{labels.profileCard}</CardTitle>
            <CardDescription>{labels.profileDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                mutation.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="agency-id">{labels.agencyId}</Label>
                <Input id="agency-id" value={agency?.id ?? ''} disabled readOnly />
              </div>

              <div className="space-y-2">
                <Label htmlFor="agency-name">{labels.agencyName}</Label>
                <Input
                  id="agency-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={mutation.isPending}
                  maxLength={255}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="agency-slug">{labels.agencySlug}</Label>
                <Input
                  id="agency-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  disabled={mutation.isPending}
                  maxLength={100}
                />
                <p className="text-xs text-muted-foreground">{labels.slugHelp}</p>
              </div>

              {error && <p className="text-sm font-medium text-destructive">{error}</p>}

              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {mutation.isPending ? labels.saving : labels.save}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{labels.securityCard}</CardTitle>
            <CardDescription>{labels.securityDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                setPasswordError(null);
                passwordMutation.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="current-password">{labels.currentPassword}</Label>
                <Input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={passwordMutation.isPending}
                  autoComplete="current-password"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="new-password">{labels.newPassword}</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={passwordMutation.isPending}
                  autoComplete="new-password"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">{labels.confirmPassword}</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={passwordMutation.isPending}
                  autoComplete="new-password"
                />
              </div>

              {passwordError && <p className="text-sm font-medium text-destructive">{passwordError}</p>}

              <Button type="submit" disabled={passwordMutation.isPending}>
                {passwordMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {passwordMutation.isPending ? labels.updatingPassword : labels.updatePassword}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default AgencyProfile;
