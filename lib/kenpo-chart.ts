/** The Kenpo lineage chart that comes with the app. */
import data from "./kenpo-chart.json";
import { lineageSchema } from "./lineage";

export const kenpoChart = lineageSchema.parse(data);
