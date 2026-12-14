"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { SceneAccount } from "./scene-access";
import ProfileAvatar from "./profile-avatar";
import SceneWordmark from "./scene-wordmark";

export type AccountIdentity = Pick<SceneAccount, "name" | "role"> & { photo: string | null };

export default function AccountPass({
  identity,
  syncStatus,
  onProfile,
  profileLinkId,
  current,
  disabled,
}: {
  identity: AccountIdentity;
  syncStatus?: ReactNode;
  onProfile: MouseEventHandler<HTMLButtonElement>;
  profileLinkId?: string;
  current?: boolean;
  disabled?: boolean;
}) {
  const { name, role, photo } = identity;
  return (
    <div className="account-pass">
      <button
        type="button"
        id={profileLinkId}
        className="account-profile-link"
        title={profileLinkId ? undefined : "Edit profile and manage account settings"}
        aria-current={current ? "page" : undefined}
        onClick={onProfile}
        disabled={disabled}
      >
        <span className="account-settings-avatar">
          <ProfileAvatar photo={photo} name={name} />
        </span>
        <span className="account-name">
          <strong title={name}>{name}</strong>
          <span>{role === "owner" ? "Owner" : "Member"}</span>
        </span>
        <span className="account-edit-label">
          Edit profile <ChevronRight size={15} aria-hidden="true" />
        </span>
        <SceneWordmark decorative />
      </button>
      {syncStatus}
    </div>
  );
}
