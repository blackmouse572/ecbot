import { useMe } from "@/hooks/api";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { Outlet } from "react-router-dom";
import {
  ProfileDeleteSection,
  ProfileGeneralSection,
  ProfileMfaSection,
  ProfileExportSection,
  ProfilePasswordSection,
} from "./components";

export const ProfileDetail = () => {
  const { user, isPending: isLoading, isError, error } = useMe();

  if (isLoading || !user) {
    return <SingleColumnPageSkeleton sections={1} />;
  }

  if (isError) {
    throw error;
  }
  return (
    <div className="flex flex-col gap-y-3">
      <ProfileGeneralSection user={user} />
      <ProfilePasswordSection />
      <ProfileMfaSection user={user} />
      <ProfileExportSection />
      <ProfileDeleteSection user={user} />
      <Outlet />
    </div>
  );
};
