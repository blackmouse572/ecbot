import { AnimatedItem, useNewItems } from "@/components/animated-list";
import {
  useApplyCustomerTag,
  useCustomerTagAssignments,
  useRemoveCustomerTag,
} from "@/hooks/api/customer-tag-assignments";
import {
  useCustomerTagList,
  type CustomerTagGetResponseDto,
} from "@/hooks/api/customer-tags";
import { XMarkMini } from "@medusajs/icons";
import { isTempId } from "@/libs/optimistic";
import { Badge, Text, toast } from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import { IconTag } from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CustomerTagPicker } from "../customer-tag-picker";

export function TagsSection({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { assignments, isError, isSuccess } =
    useCustomerTagAssignments(customerId);
  const { tags: catalog } = useCustomerTagList();
  const apply = useApplyCustomerTag(customerId);
  const remove = useRemoveCustomerTag(customerId);

  const appliedTagIds = useMemo(
    () =>
      new Set(assignments.map((a) => a.tag?.id).filter(Boolean) as string[]),
    [assignments],
  );

  const tagIds = useMemo(
    () =>
      isSuccess
        ? (assignments.map((a) => a.tag?.id).filter(Boolean) as string[])
        : undefined,
    [assignments, isSuccess],
  );
  const isNew = useNewItems(tagIds);
  // Tags change on screen at once, so several can be tapped in a row; a
  // failed save puts the old tags back and says so.
  const onError = () =>
    toast.error(t("conversations.customer.panel.tags.failed"));
  const applyTag = (tagId: string) => apply.mutate(tagId, { onError });
  const removeTag = (tagId: string) => remove.mutate(tagId, { onError });
  const picker = (
    <CustomerTagPicker
      tags={catalog}
      appliedTagIds={appliedTagIds}
      onApply={applyTag}
      onRemove={removeTag}
    />
  );

  return (
    <div className="flex flex-col gap-y-2">
      {isError ? (
        <Text size="small" className="text-ui-fg-error">
          {t("general.loadFailed")}
        </Text>
      ) : assignments.length === 0 ? (
        <NoRecords
          size="small"
          title={t("conversations.customer.panel.tags.empty")}
          message={t("conversations.customer.panel.tags.emptyHint")}
          icon={<IconTag />}
        />
      ) : (
        <ul className="flex flex-wrap items-center gap-1.5">
          <AnimatePresence initial={false}>
            {assignments.map((assignment) =>
              assignment.tag ? (
                // Keyed by tag: the row id changes once the save lands.
                <AnimatedItem
                  key={assignment.tag.id}
                  variant="chip"
                  flash={isNew(assignment.tag.id) && !isTempId(assignment.id)}
                >
                  <TagChip
                    tag={assignment.tag}
                    onRemove={() => removeTag(assignment.tag.id)}
                  />
                </AnimatedItem>
              ) : null,
            )}
            {/* The add button sits in the row with the tags it adds to. */}
            <motion.li key="picker" layout="position">
              {picker}
            </motion.li>
          </AnimatePresence>
        </ul>
      )}

      {(isError || assignments.length === 0) && <div>{picker}</div>}
    </div>
  );
}

function TagLabel({ tag }: { tag: CustomerTagGetResponseDto }) {
  return (
    <span className="flex items-center gap-x-1.5">
      {tag.emoji ? <span aria-hidden>{tag.emoji}</span> : null}
      <span>{tag.name}</span>
    </span>
  );
}

function TagChip({
  tag,
  onRemove,
}: {
  tag: CustomerTagGetResponseDto;
  onRemove: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Badge
      size="small"
      className="group-data-[flash]/item:animate-item-flash flex items-center gap-x-1"
    >
      <TagLabel tag={tag} />
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("conversations.customer.panel.tags.remove")}
        className="text-ui-fg-subtle hover:text-ui-fg-base"
      >
        <XMarkMini />
      </button>
    </Badge>
  );
}
