import type { Schemas } from "./api";

export type ReportInterval = "day" | "week" | "month";

export interface IReportRange {
  from: string;
  to: string;
  interval: ReportInterval;
}

export type IUserReport = Schemas["UserReportDto"];
export type IOrderFunnel = Schemas["OrderFunnelDto"];
export type IOrderReport = Schemas["OrderReportDto"];
export type IProductReport = Schemas["ProductReportDto"];
export type IQueryStat = Schemas["QueryStatDto"];
export type ISearchReport = Schemas["SearchReportDto"];
