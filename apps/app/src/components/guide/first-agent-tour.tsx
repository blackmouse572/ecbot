import { Sparkles } from "@medusajs/icons";
import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useEffect, type FC } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { FeatureArt } from "./feature-art";
import "./onboarding-tour.css";
import { findFirstAgentStep } from "./tour-targets";

interface FirstAgentTourProps {
  onClose: () => void;
}

/**
 * One card on a new workspace's dashboard, pointing at the checklist's
 * "Tạo agent đầu tiên" row. Its button opens the builder that row links to;
 * the X or Escape just closes it. Same driver.js card as the tour after the
 * first agent goes live.
 */
export const FirstAgentTour: FC<FirstAgentTourProps> = ({ onClose }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    const target = findFirstAgentStep();
    if (!target) return onClose();
    const builder = target.getAttribute("href");
    let art: Root | undefined;
    let closed = false;

    const close = (openBuilder: boolean) => {
      if (closed) return;
      closed = true;
      tour.destroy();
      const root = art;
      // Unmounting a root while React renders warns; defer it.
      queueMicrotask(() => root?.unmount());
      onClose();
      if (openBuilder && builder) navigate(builder);
    };

    const tour: Driver = driver({
      popoverClass: "ecbot-tour",
      animate: !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      overlayColor: "var(--bg-overlay)",
      overlayOpacity: 1,
      stagePadding: 0,
      stageRadius: 8,
      popoverOffset: 12,
      smoothScroll: true,
      overlayClickBehavior: () => {},
      showButtons: ["next", "close"],
      doneBtnText: t("guide.firstAgent.start"),
      onHighlighted: () => tour.refresh(),
      onDoneClick: () => close(true),
      onDestroyStarted: () => close(false),
      steps: [
        {
          element: target,
          popover: {
            title: t("guide.firstAgent.title"),
            description: t("guide.firstAgent.body"),
            side: "bottom",
            align: "start",
          },
        },
      ],
      onPopoverRender: (popover) => {
        popover.closeButton.setAttribute("aria-label", t("guide.tour.skip"));
        // The shared tour CSS forces the dots on; one card has none.
        popover.progress.style.setProperty("display", "none", "important");
        const container = document.createElement("div");
        container.className = "ecbot-tour-art";
        popover.wrapper.prepend(container);
        art = createRoot(container);
        art.render(
          <FeatureArt
            feature="chatbot"
            icon={<Sparkles />}
            className="max-w-none rounded-none"
          />,
        );
      },
    });
    tour.drive();

    return () => {
      if (closed) return;
      closed = true;
      tour.destroy();
      const root = art;
      queueMicrotask(() => root?.unmount());
    };
  }, [navigate, onClose, t]);

  return null;
};
