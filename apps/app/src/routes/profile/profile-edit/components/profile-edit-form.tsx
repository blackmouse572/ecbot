import { RouteDrawer, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useAllCountriesShare, useUpdateProfile } from "@/hooks/api";
import { presetFromUserAvatarUrl, userAvatarUrl } from "@/libs/user-avatar";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input, Select, toast } from "@medusajs/ui";
import type { UserProfileResponseDto } from "@repo/client";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { profileEditSchema, type ProfileEditFormData } from "../schemas";
import { ProfileAvatarField } from "./profile-avatar-field";

type ProfileEditFormProps = { user: UserProfileResponseDto };

/** The signed-in user's avatar, name and country. */
export const ProfileEditForm: FC<ProfileEditFormProps> = ({ user }) => {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const { countries } = useAllCountriesShare();
  const { mutateAsync, isPending } = useUpdateProfile();

  // Same precedence as the user menu: an uploaded photo wins.
  const currentUrl = user.photo?.cdnUrl ?? user.avatar ?? undefined;

  const form = useForm<ProfileEditFormData>({
    resolver: zodResolver(profileEditSchema()),
    defaultValues: {
      name: user.name ?? "",
      country: user.country?.id ?? "",
      preset: presetFromUserAvatarUrl(currentUrl),
    },
  });
  const preset = form.watch("preset");

  const handleSubmit = form.handleSubmit(
    async ({ name, country, avatar, preset }) => {
      // Neither a file nor a changed preset keeps the current avatar.
      const presetUrl = preset ? userAvatarUrl(preset) : undefined;

      try {
        await mutateAsync({
          name,
          country,
          image: avatar,
          avatar: !avatar && presetUrl !== currentUrl ? presetUrl : undefined,
        });
        toast.success(t("profile.edit.success"));
        handleSuccess();
      } catch (error) {
        toast.error(readApiError(error).message ?? t("profile.edit.error"));
      }
    },
  );

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
          <Form.Field
            control={form.control}
            name="avatar"
            render={({ field, fieldState }) => (
              <Form.Item>
                <Form.Label>{t("profile.fields.avatar")}</Form.Label>
                <Form.Control>
                  <ProfileAvatarField
                    currentUrl={currentUrl}
                    preset={preset}
                    onPresetChange={(next) => {
                      form.setValue("preset", next);
                      field.onChange(undefined);
                    }}
                    onFileChange={(file) => {
                      form.setValue("preset", undefined);
                      field.onChange(file);
                    }}
                    fallback={(user.name || user.email || "?")[0].toUpperCase()}
                    hasError={!!fieldState.error}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name="name"
            render={({ field }) => (
              <Form.Item>
                <Form.Label>{t("fields.name")}</Form.Label>
                <Form.Control>
                  <Input {...field} autoComplete="name" />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name="country"
            render={({ field: { onChange, ref, ...field } }) => (
              <Form.Item>
                <Form.Label>{t("profile.fields.country")}</Form.Label>
                <Form.Control>
                  <Select {...field} onValueChange={onChange}>
                    <Select.Trigger ref={ref}>
                      <Select.Value />
                    </Select.Trigger>
                    <Select.Content>
                      {(countries ?? []).map((country) => (
                        <Select.Item key={country.id} value={country.id}>
                          {country.name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
        </RouteDrawer.Body>
        <RouteDrawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteDrawer.Close asChild>
              <Button size="small" variant="secondary">
                {t("actions.cancel")}
              </Button>
            </RouteDrawer.Close>
            <Button size="small" type="submit" isLoading={isPending}>
              {t("actions.save")}
            </Button>
          </div>
        </RouteDrawer.Footer>
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
