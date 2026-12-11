import type { Express, NextFunction, Request, Response } from "express";

export function getExpressApp(): Promise<Express>;
export default function handler(
  req: Request | Record<string, unknown>,
  res: Response | Record<string, unknown>,
  next?: NextFunction
): Promise<unknown>;
