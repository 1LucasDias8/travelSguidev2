import type { Express } from "express";

export function getExpressApp(): Promise<Express>;
export default function handler(req: any, res: any): Promise<any>;
