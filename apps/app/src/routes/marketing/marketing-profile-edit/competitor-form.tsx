import { RouteDrawer, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import {
  marketingProfileKeys,
  useUpdateMarketingProfile,
  type MarketingProfileGetResponseDto,
} from "@/hooks/api/marketing-profile";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, IconButton, Input, Select, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import type { FC } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_LIMITS } from "../constants";
import {
  profileCompetitorSchema,
  type ProfileCompetitorFormData,
} from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";
import { competitorKey } from "../utils";

type Props = {
  profile: MarketingProfileGetResponseDto;
  /** The saved competitor to edit; none adds one. */
  index?: number;
};

const FIELDS = ["url", "promise", "audience", "price", "delivery"] as const;
const LABELS = ["WIN", "LEARN", "SKIP"] as const;

/** One competitor: what their page says, and what the shop takes from it. */
export const CompetitorForm: FC<Props> = ({ profile, index }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const { save, isPending } = useSaveProfile();
  const update = useUpdateMarketingProfile(workspaceSlug);
  const { remove: removeLater } = useUndoableDelete();
  const queryClient = useQueryClient();
  const saved = index === undefined ? undefined : profile.competitors[index];
  const form = useForm<ProfileCompetitorFormData>({
    resolver: zodResolver(profileCompetitorSchema),
    defaultValues: {
      name: saved?.name ?? "",
      url: saved?.url ?? "",
      promise: saved?.promise ?? "",
      audience: saved?.audience ?? "",
      price: saved?.price ?? "",
      delivery: saved?.delivery ?? "",
      gaps: saved?.gaps ?? [{ label: "WIN", text: "" }],
    },
  });
  const gaps = useFieldArray({ control: form.control, name: "gaps" });

  const handleSubmit = form.handleSubmit((data) => {
    const competitor = {
      name: data.name,
      url: data.url || null,
      promise: data.promise || null,
      audience: data.audience || null,
      price: data.price || null,
      delivery: data.delivery || null,
      readAt: saved?.readAt ?? null,
      gaps: data.gaps.filter((gap) => gap.text),
      source: "USER" as const,
    };
    const competitors = profile.competitors.map((c) => ({
      ...c,
      readAt: c.readAt ?? null,
    }));
    if (index === undefined) competitors.push(competitor);
    else competitors[index] = competitor;
    return save({ competitors });
  });

  const handleDelete = () => {
    if (!saved) return;
    const id = competitorKey(saved);
    removeLater({
      id,
      message: t("marketing.profile.competitor.deleted", { name: saved.name }),
      failedMessage: t("marketing.profile.error"),
      // Read the list when the delete goes out, so an edit made during the
      // Hoàn tác window is kept.
      commit: () => {
        const latest =
          queryClient.getQueryData<MarketingProfileGetResponseDto>(
            marketingProfileKeys.detail(workspaceSlug),
          ) ?? profile;
        return update.mutateAsync({
          competitors: latest.competitors.filter(
            (c) => competitorKey(c) !== id,
          ),
        });
      },
    });
    handleSuccess();
  };

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.profile.competitor.hint")}
          </Text>
          <Form.Field
            control={form.control}
            name="name"
            render={({ field }) => (
              <Form.Item>
                <Form.Label>
                  {t("marketing.profile.competitor.name")}
                </Form.Label>
                <Form.Control>
                  <Input {...field} autoFocus={!saved} />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          {FIELDS.map((name) => (
            <Form.Field
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label optional>
                    {t(`marketing.profile.competitor.${name}`)}
                  </Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      type={name === "url" ? "url" : "text"}
                      placeholder={t(
                        `marketing.profile.competitor.${name}Placeholder`,
                      )}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          ))}
          <div className="flex flex-col gap-y-2">
            <Text size="small" weight="plus">
              {t("marketing.profile.gaps.title")}
            </Text>
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketing.profile.gaps.hint")}
            </Text>
            {gaps.fields.map((row, i) => (
              <div key={row.id} className="flex items-start gap-x-2">
                <Form.Field
                  control={form.control}
                  name={`gaps.${i}.label`}
                  render={({ field: { value, onChange, ref, ...field } }) => (
                    <Form.Item className="w-36 shrink-0">
                      <Form.Control>
                        <Select
                          {...field}
                          value={value}
                          onValueChange={onChange}
                        >
                          <Select.Trigger
                            ref={ref}
                            aria-label={t("marketing.profile.gaps.label")}
                          >
                            <Select.Value />
                          </Select.Trigger>
                          <Select.Content>
                            {LABELS.map((label) => (
                              <Select.Item key={label} value={label}>
                                {t(`marketing.profile.gaps.labels.${label}`)}
                              </Select.Item>
                            ))}
                          </Select.Content>
                        </Select>
                      </Form.Control>
                    </Form.Item>
                  )}
                />
                <Form.Field
                  control={form.control}
                  name={`gaps.${i}.text`}
                  render={({ field }) => (
                    <Form.Item className="flex-1">
                      <Form.Control>
                        <Input
                          {...field}
                          aria-label={t("marketing.profile.gaps.text")}
                          placeholder={t(
                            "marketing.profile.gaps.textPlaceholder",
                          )}
                        />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
                <IconButton
                  type="button"
                  variant="transparent"
                  aria-label={t("actions.delete")}
                  onClick={() => gaps.remove(i)}
                >
                  <IconTrash className="size-4" />
                </IconButton>
              </div>
            ))}
            {gaps.fields.length < MARKETING_PROFILE_LIMITS.gaps && (
              <Button
                type="button"
                size="small"
                variant="secondary"
                className="self-start"
                onClick={() => gaps.append({ label: "WIN", text: "" })}
              >
                <IconPlus className="size-4" />
                {t("marketing.profile.gaps.add")}
              </Button>
            )}
          </div>
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending}>
          {saved && (
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={handleDelete}
            >
              <IconTrash className="size-4" />
              {t("actions.delete")}
            </Button>
          )}
        </ProfileFormFooter>
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
