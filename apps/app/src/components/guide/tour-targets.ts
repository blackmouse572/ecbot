import { ROUTES } from "@/routes/constants";

// On screen: laid out (the desktop sidebar stays in the DOM, hidden, while
// the phone sheet is open) and not folded away under its section.
const shown = (element: HTMLElement) =>
  element.getBoundingClientRect().width > 0 && !element.closest("[inert]");

/** The sidebar link or phone tab of a page, when one is on screen. */
export const findLink = (route: string) =>
  [
    ...document.querySelectorAll<HTMLElement>(
      `aside a[href$="/${route}"], [data-tab-bar] a[href$="/${route}"]`,
    ),
  ].find(shown);

/** Where a tour step points: the page's own link, else the one that leads
 * to it, Agent while its sub-pages are folded or Thêm on a phone. */
export const findStepTarget = (route: string) =>
  findLink(route) ?? findLink(ROUTES.Chatbot) ?? findLink(ROUTES.More);

/** The dashboard checklist's "Tạo agent đầu tiên" row, when on screen. */
export const findFirstAgentStep = () =>
  [
    ...document.querySelectorAll<HTMLElement>('[data-tour-step="chatbot"]'),
  ].find(shown);
