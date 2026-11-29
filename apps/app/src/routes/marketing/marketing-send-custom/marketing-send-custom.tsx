import { RouteFocusModal } from "@/components/modals";
import { CustomSendForm } from "./components/custom-send-form";

/** Tạo tuỳ chỉnh: a send to customers the shop picks by conditions. */
export const MarketingSendCustom = () => (
  <RouteFocusModal>
    <CustomSendForm />
  </RouteFocusModal>
);
