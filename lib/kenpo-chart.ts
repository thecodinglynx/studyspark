/** The Kenpo lineage chart that comes with the app. */
import data from "./kenpo-chart.json";
import references from "./kenpo-references.json";
import { lineageSchema, type LineageReferences } from "./lineage";

export const kenpoChart = lineageSchema.parse(data);

export const kenpoReferences: LineageReferences = references;
