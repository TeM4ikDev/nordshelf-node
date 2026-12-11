import type { Schemas } from "./api";

export type UserRoles = Schemas["UserResponseDto"]["role"];

export const UserRoles = {
    User: 'USER',
    Analyst: 'ANALYST',
    Admin: 'ADMIN',
} as const satisfies Record<string, UserRoles>;

export const RoleLabels: Record<UserRoles, string> = {
    [UserRoles.User]: 'Customer',
    [UserRoles.Analyst]: 'Analyst',
    [UserRoles.Admin]: 'Administrator',
};

export async function onRequest<T>(request: Promise<T>): Promise<T | null> {
    try {
        return await request;
    } catch (err) {
        console.error(err);
        return null;
    }
}
