import type { Schemas } from "./api";

export type IUser = Schemas["UserResponseDto"];
export type IAuthResponse = Schemas["AuthResponseDto"];
export type ILoginPayload = Schemas["LoginDto"];
export type IRegisterPayload = Schemas["RegisterDto"];
export type IUpdateProfilePayload = Schemas["UpdateProfileDto"];
export type IChangePasswordPayload = Schemas["ChangePasswordDto"];
