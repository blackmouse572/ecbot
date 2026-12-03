import { RouteFocusModal } from "@/components/modals";
import { PostComposeForm } from "../components/post-compose/post-compose-form";

/** Soạn bài: a new post. */
export const MarketingPostCreate = () => (
  <RouteFocusModal>
    <PostComposeForm />
  </RouteFocusModal>
);
