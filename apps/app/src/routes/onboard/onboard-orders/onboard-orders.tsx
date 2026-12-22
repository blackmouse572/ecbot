import { useTrackOnce } from "@/analytics/use-track-once";
import { useUpdateOrderSettings } from "@/hooks/api/orders";
import { useListTools } from "@/hooks/api/tools";
import { readApiError } from "@/libs/api-error";
import { docsUrl } from "@/libs/docs-url";
import { EASE_OUT, ENTER_LIFT_180 } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { RETURN_TO_PARAM } from "@/utils/origin-agent";
import {
  ArrowUpRightOnBox,
  Book,
  CheckCircleSolid,
  Globe,
  SquareBlueSolid,
  SquarePurpleSolid,
} from "@medusajs/icons";
import { Button, Heading, RadioGroup, Text, clx, toast } from "@medusajs/ui";
import { LogoBox } from "@repo/ui/common-components";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { OnboardLayout, OnboardSteps } from "../onboard-select/components";
import { SIGNUP_STEPS } from "../onboard-select/constants";
import { ONBOARD_ORDERS_PARAMS, type OrderMode } from "./constants";

const BLOCK_ENTRANCE = clx(
  ENTER_LIFT_180,
  "motion-reduce:[transition-delay:0ms]",
);

/** The tool kinds a shop can connect its order system with. */
const CONNECT_ROWS = [
  { type: "marketplace", icon: <Globe /> },
  { type: "mcp", icon: <SquarePurpleSolid /> },
  { type: "http", icon: <SquareBlueSolid /> },
] as const;

/**
 * Sign-up, screen 2: does Ecbot record orders, or send them to the shop's own
 * system? The answer sets "Quản lý đơn hàng trong Ecbot", then the owner goes
 * on to the agent builder with the welcome screen's answers.
 */
export const OnboardOrders = () => {
  const { t, i18n } = useTranslation();
  useTrackOnce("onboarding_step_viewed", { step: "orders" }, "orders");
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();
  const workspace = searchParams.get(ONBOARD_ORDERS_PARAMS.workspace) ?? "";
  // Kept in the link, so a tool flow brings the owner back to the same pick.
  const mode: OrderMode =
    searchParams.get(ONBOARD_ORDERS_PARAMS.mode) === "system"
      ? "system"
      : "self";
  const { mutateAsync, isPending } = useUpdateOrderSettings(workspace);
  const { tools } = useListTools(workspace, undefined, {
    enabled: !!workspace && mode === "system",
  });

  if (!workspace) {
    return <Navigate to={`/${ROUTES.Onboard}`} replace />;
  }

  const pick = (value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(ONBOARD_ORDERS_PARAMS.mode, value);
    setSearchParams(next, { replace: true });
  };

  const builderPath = () => {
    const params = new URLSearchParams(searchParams);
    params.delete(ONBOARD_ORDERS_PARAMS.workspace);
    params.delete(ONBOARD_ORDERS_PARAMS.mode);
    return `/${workspace}/${ROUTES.Chatbot}/create?${params}`;
  };

  // Skipping counts as "Ecbot tự ghi đơn": both buttons save the current pick.
  const finish = async () => {
    try {
      await mutateAsync({ enabled: mode === "self" });
      navigate(builderPath());
    } catch (e) {
      toast.error(readApiError(e).message ?? t("onboard.orders.error"));
    }
  };

  const here = `${location.pathname}${location.search}`;
  const toolPath = (type: string) =>
    `/${workspace}/${ROUTES.Tools}/new?${new URLSearchParams({
      type,
      [RETURN_TO_PARAM]: here,
    })}`;

  return (
    <OnboardLayout>
      <div className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-8 px-4 py-8">
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:0ms]",
            "flex flex-col items-center gap-4 text-center",
          )}
        >
          <OnboardSteps step={2} total={SIGNUP_STEPS} />
          <LogoBox />
          <div>
            <Heading className="font-bold">{t("onboard.orders.title")}</Heading>
            <Text size="small" leading="normal" className="text-ui-fg-subtle">
              {t("onboard.orders.description")}
            </Text>
          </div>
        </div>
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:60ms]",
            "flex w-full flex-col",
          )}
        >
          <RadioGroup
            aria-label={t("onboard.orders.title")}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            value={mode}
            onValueChange={pick}
          >
            <ModeTile
              value="self"
              icon={<Book />}
              title={t("onboard.orders.self.title")}
              description={t("onboard.orders.self.description")}
            />
            <ModeTile
              value="system"
              icon={<ArrowUpRightOnBox />}
              title={t("onboard.orders.system.title")}
              description={t("onboard.orders.system.description")}
            />
          </RadioGroup>
          <AnimatePresence initial={false}>
            {mode === "system" && (
              // Height opens and closes the rows in place. The negative margin
              // and padding leave room for the list's border, which overflow
              // would otherwise clip; pt-7 carries the gap above.
              <motion.div
                key="connect"
                initial={
                  reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
                }
                animate={
                  reduceMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }
                }
                exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="-mx-1 -mb-1 overflow-hidden"
              >
                <div className="px-1 pt-7 pb-1">
                  <div className="flex flex-col gap-2">
                    <Text size="small" weight="plus">
                      {t("onboard.orders.connect.title")}{" "}
                      <span className="text-ui-fg-muted font-normal">
                        {t("onboard.orders.connect.optional")}
                      </span>
                    </Text>
                    <div className="shadow-borders-base bg-ui-bg-base divide-y rounded-lg">
                      {CONNECT_ROWS.map((row) => (
                        <div
                          key={row.type}
                          className="flex items-center gap-x-3 px-3 py-2"
                        >
                          <span className="bg-ui-bg-subtle text-ui-fg-subtle flex size-7 shrink-0 items-center justify-center rounded-md">
                            {row.icon}
                          </span>
                          <Text size="small" weight="plus" className="flex-1">
                            {t(`onboard.orders.connect.${row.type}.title`)}
                          </Text>
                          <Button size="small" variant="secondary" asChild>
                            <Link to={toolPath(row.type)}>
                              {t(`onboard.orders.connect.${row.type}.action`)}
                            </Link>
                          </Button>
                        </div>
                      ))}
                    </div>
                    {!!tools?.length && (
                      <Text
                        size="small"
                        className="text-ui-fg-subtle flex items-start gap-x-1.5"
                      >
                        <CheckCircleSolid className="text-ui-fg-interactive mt-0.5 shrink-0" />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {t("onboard.orders.connect.connected", {
                            names: tools
                              .map((tool) => tool.displayName)
                              .join(", "),
                          })}
                        </span>
                      </Text>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:120ms]",
            "flex w-full max-w-[300px] flex-col items-center gap-3",
          )}
        >
          <Button className="w-full" isLoading={isPending} onClick={finish}>
            {t("onboard.orders.continue")}
          </Button>
          <Button
            variant="transparent"
            size="small"
            disabled={isPending}
            onClick={finish}
          >
            {mode === "self"
              ? t("onboard.orders.skip")
              : t("onboard.orders.later")}
          </Button>
        </div>
        <Text size="small" className="text-ui-fg-subtle text-center">
          {t("onboard.orders.footnote")}{" "}
          <a
            href={docsUrl("marketing/orders", i18n.language)}
            target="_blank"
            rel="noreferrer"
            className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover"
          >
            {t("onboard.orders.learnMore")}
          </a>
        </Text>
      </div>
    </OnboardLayout>
  );
};

const ModeTile: FC<{
  value: OrderMode;
  icon: ReactNode;
  title: string;
  description: string;
}> = ({ value, icon, title, description }) => (
  <label className="shadow-borders-base bg-ui-bg-base hover:bg-ui-bg-base-hover has-[[data-state=checked]]:shadow-borders-interactive-with-active relative flex cursor-pointer flex-col items-center gap-y-3 rounded-lg px-4 pt-6 pb-5 text-center transition-[color,background-color,box-shadow]">
    <RadioGroup.Item value={value} className="absolute top-3 right-3" />
    <span className="bg-ui-bg-subtle text-ui-fg-subtle flex size-10 items-center justify-center rounded-lg">
      {icon}
    </span>
    <span className="flex flex-col gap-y-0.5">
      <Text size="small" weight="plus" leading="compact">
        {title}
      </Text>
      <Text size="small" leading="compact" className="text-ui-fg-subtle">
        {description}
      </Text>
    </span>
  </label>
);
