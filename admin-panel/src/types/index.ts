import type { Schemas } from "./api";

export type UserRole = Schemas["UserResponseDto"]["role"];

export const UserRoles = {
  User: "USER",
  Analyst: "ANALYST",
  Admin: "ADMIN",
} as const satisfies Record<string, UserRole>;

export const RoleOptions: { label: string; value: UserRole }[] = [
  { label: "Customer", value: UserRoles.User },
  { label: "Analyst", value: UserRoles.Analyst },
  { label: "Administrator", value: UserRoles.Admin },
];

export type IUser = Schemas["UserResponseDto"];

export type NotificationStatus = Schemas["NotificationResponseDto"]["status"];

export const NotificationStatuses = {
  Pending: "pending",
  Retrying: "retrying",
  Sent: "sent",
  Failed: "failed",
} as const satisfies Record<string, NotificationStatus>;

export type INotification = Schemas["NotificationResponseDto"];

export interface IApiError {
  error?: string;
  errors?: Record<string, string[]>;
}
